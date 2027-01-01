//! Measures only the sound an app plays itself.
//!
//! The per-app number in the volume mixer isn't enough: Discord also listens to
//! everything the computer plays, and Windows counts that as Discord's sound.
//! Samples are read, turned into one loudness number and dropped.

use std::ffi::c_void;
use std::mem::{size_of, ManuallyDrop};
use std::sync::mpsc::{channel, Sender};
use std::time::Duration;

use windows::core::{implement, Error, Interface, Ref, Result, HRESULT};
use windows::Win32::Foundation::{CloseHandle, E_FAIL, HANDLE};
use windows::Win32::Media::Audio::{
    ActivateAudioInterfaceAsync, IActivateAudioInterfaceAsyncOperation,
    IActivateAudioInterfaceCompletionHandler, IActivateAudioInterfaceCompletionHandler_Impl,
    IAudioCaptureClient, IAudioClient, AUDCLNT_BUFFERFLAGS_SILENT, AUDCLNT_SHAREMODE_SHARED,
    AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM, AUDCLNT_STREAMFLAGS_EVENTCALLBACK,
    AUDCLNT_STREAMFLAGS_LOOPBACK, AUDIOCLIENT_ACTIVATION_PARAMS, AUDIOCLIENT_ACTIVATION_PARAMS_0,
    AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK, AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS,
    PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE, VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK,
    WAVEFORMATEX, WAVE_FORMAT_PCM,
};
use windows::Win32::System::Com::StructuredStorage::PROPVARIANT;
use windows::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
};
use windows::Win32::System::Threading::CreateEventW;
use windows::Win32::System::Variant::VT_BLOB;

const RATE: u32 = 48_000;
const CHANNELS: u16 = 2;
const BUFFER_100NS: i64 = 2_000_000; // 200 ms

/// The main process of each running copy of an app. Its helper processes, where
/// Discord plays its sound, come along with it.
pub fn main_processes(exe: &str) -> Vec<u32> {
    let mut matching = Vec::new();
    unsafe {
        let Ok(snapshot) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
            return Vec::new();
        };
        let mut entry = PROCESSENTRY32W {
            dwSize: size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        let mut next = Process32FirstW(snapshot, &mut entry);
        while next.is_ok() {
            let length = entry.szExeFile.iter().position(|c| *c == 0).unwrap_or(260);
            let name = String::from_utf16_lossy(&entry.szExeFile[..length]);
            if name.to_lowercase() == exe {
                matching.push((entry.th32ProcessID, entry.th32ParentProcessID));
            }
            next = Process32NextW(snapshot, &mut entry);
        }
        let _ = CloseHandle(snapshot);
    }
    matching
        .iter()
        .filter(|(_, parent)| !matching.iter().any(|(pid, _)| pid == parent))
        .map(|(pid, _)| *pid)
        .collect()
}

#[implement(IActivateAudioInterfaceCompletionHandler)]
struct Ready(Sender<()>);

impl IActivateAudioInterfaceCompletionHandler_Impl for Ready_Impl {
    fn ActivateCompleted(&self, _: Ref<IActivateAudioInterfaceAsyncOperation>) -> Result<()> {
        let _ = self.0.send(());
        Ok(())
    }
}

pub struct Capture {
    client: IAudioClient,
    reader: IAudioCaptureClient,
    event: HANDLE,
}

impl Capture {
    pub fn open(pid: u32) -> Result<Self> {
        let mut params = AUDIOCLIENT_ACTIVATION_PARAMS {
            ActivationType: AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK,
            Anonymous: AUDIOCLIENT_ACTIVATION_PARAMS_0 {
                ProcessLoopbackParams: AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS {
                    TargetProcessId: pid,
                    ProcessLoopbackMode: PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE,
                },
            },
        };
        unsafe {
            // Points at `params` on the stack, so it must not be freed by Windows.
            let mut options = ManuallyDrop::new(PROPVARIANT::default());
            let inner = &mut *options.Anonymous.Anonymous;
            inner.vt = VT_BLOB;
            inner.Anonymous.blob.cbSize = size_of::<AUDIOCLIENT_ACTIVATION_PARAMS>() as u32;
            inner.Anonymous.blob.pBlobData = (&raw mut params).cast();

            let (sender, ready) = channel();
            let handler: IActivateAudioInterfaceCompletionHandler = Ready(sender).into();
            let operation = ActivateAudioInterfaceAsync(
                VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK,
                &IAudioClient::IID,
                Some(&raw const *options),
                &handler,
            )?;
            ready
                .recv_timeout(Duration::from_secs(3))
                .map_err(|_| Error::new(E_FAIL, "Windows didn't answer"))?;
            let mut result = HRESULT(0);
            let mut unknown = None;
            operation.GetActivateResult(&mut result, &mut unknown)?;
            result.ok()?;
            let client: IAudioClient = unknown.ok_or_else(|| Error::from(E_FAIL))?.cast()?;

            let align = CHANNELS * 2;
            let format = WAVEFORMATEX {
                wFormatTag: WAVE_FORMAT_PCM as u16,
                nChannels: CHANNELS,
                nSamplesPerSec: RATE,
                nAvgBytesPerSec: RATE * align as u32,
                nBlockAlign: align,
                wBitsPerSample: 16,
                cbSize: 0,
            };
            client.Initialize(
                AUDCLNT_SHAREMODE_SHARED,
                AUDCLNT_STREAMFLAGS_LOOPBACK
                    | AUDCLNT_STREAMFLAGS_EVENTCALLBACK
                    | AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM,
                BUFFER_100NS,
                0,
                &format,
                None,
            )?;
            // Windows insists on an event for this kind of stream. The caller
            // reads on its own schedule, so nobody waits for it.
            let event = CreateEventW(None, false, false, None)?;
            let capture = client
                .SetEventHandle(event)
                .and_then(|_| client.GetService::<IAudioCaptureClient>())
                .and_then(|reader| client.Start().map(|_| reader));
            match capture {
                Ok(reader) => Ok(Self {
                    client,
                    reader,
                    event,
                }),
                Err(error) => {
                    let _ = CloseHandle(event);
                    Err(error)
                }
            }
        }
    }

    /// Loudness since the last call, 0 to 1. No new sound counts as silence.
    pub fn loudness(&self) -> Result<f32> {
        let mut sum = 0.0f64;
        let mut count = 0usize;
        unsafe {
            while self.reader.GetNextPacketSize()? > 0 {
                let mut data: *mut u8 = std::ptr::null_mut();
                let mut frames = 0u32;
                let mut flags = 0u32;
                self.reader
                    .GetBuffer(&mut data, &mut frames, &mut flags, None, None)?;
                let length = frames as usize * CHANNELS as usize;
                count += length;
                if flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32 == 0 && !data.is_null() {
                    let samples =
                        std::slice::from_raw_parts(data.cast::<c_void>().cast::<i16>(), length);
                    sum += samples
                        .iter()
                        .map(|sample| (*sample as f64 / 32768.0).powi(2))
                        .sum::<f64>();
                }
                self.reader.ReleaseBuffer(frames)?;
            }
        }
        Ok(if count == 0 {
            0.0
        } else {
            (sum / count as f64).sqrt() as f32
        })
    }
}

impl Drop for Capture {
    fn drop(&mut self) {
        unsafe {
            let _ = self.client.Stop();
            let _ = CloseHandle(self.event);
        }
    }
}
