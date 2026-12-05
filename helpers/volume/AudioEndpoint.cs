// Windows Core Audio: default playback device volume, mute and name.
// Kept to C# 5 so Windows PowerShell 5.1's Add-Type can compile it.
using System;
using System.Runtime.InteropServices;

namespace WidgetAudio
{
    [StructLayout(LayoutKind.Sequential)]
    internal struct PropertyKey
    {
        public Guid fmtid;
        public int pid;
        public PropertyKey(Guid f, int p) { fmtid = f; pid = p; }
    }

    // PROPVARIANT is 24 bytes on x64; the padding field keeps the managed copy at least that big.
    [StructLayout(LayoutKind.Explicit)]
    internal struct PropVariant
    {
        [FieldOffset(0)] public short vt;
        [FieldOffset(8)] public IntPtr pointerValue;
        [FieldOffset(16)] public long padding;
    }

    [ComImport, Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IPropertyStore
    {
        void GetCount(out int count);
        void GetAt(int index, out PropertyKey key);
        void GetValue(ref PropertyKey key, out PropVariant value);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMMDevice
    {
        void Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
        void OpenPropertyStore(int access, out IPropertyStore store);
    }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMMDeviceEnumerator
    {
        void EnumAudioEndpoints(int dataFlow, int stateMask, out IntPtr devices);
        void GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
    }

    [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IAudioEndpointVolume
    {
        void RegisterControlChangeNotify(IntPtr notify);
        void UnregisterControlChangeNotify(IntPtr notify);
        void GetChannelCount(out uint count);
        void SetMasterVolumeLevel(float levelDb, ref Guid context);
        void SetMasterVolumeLevelScalar(float level, ref Guid context);
        void GetMasterVolumeLevel(out float levelDb);
        void GetMasterVolumeLevelScalar(out float level);
        void SetChannelVolumeLevel(uint channel, float levelDb, ref Guid context);
        void SetChannelVolumeLevelScalar(uint channel, float level, ref Guid context);
        void GetChannelVolumeLevel(uint channel, out float levelDb);
        void GetChannelVolumeLevelScalar(uint channel, out float level);
        void SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid context);
        void GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    }

    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    internal class MMDeviceEnumeratorCom { }

    public static class Endpoint
    {
        private const int ERender = 0;
        private const int EConsole = 0;
        private const int ClsCtxAll = 23;
        private static Guid IidAudioEndpointVolume = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A");
        private static PropertyKey FriendlyName = new PropertyKey(new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), 14);

        [DllImport("ole32.dll")]
        private static extern int PropVariantClear(ref PropVariant pv);

        // Always asks Windows for the *current* default device, so switching
        // speakers/headset in Windows is followed automatically.
        private static IMMDevice DefaultDevice()
        {
            IMMDeviceEnumerator enumerator = (IMMDeviceEnumerator)new MMDeviceEnumeratorCom();
            try
            {
                IMMDevice device;
                enumerator.GetDefaultAudioEndpoint(ERender, EConsole, out device);
                return device;
            }
            finally
            {
                Marshal.ReleaseComObject(enumerator);
            }
        }

        private static IAudioEndpointVolume VolumeOf(IMMDevice device)
        {
            object o;
            device.Activate(ref IidAudioEndpointVolume, ClsCtxAll, IntPtr.Zero, out o);
            return (IAudioEndpointVolume)o;
        }

        public static int GetVolume()
        {
            IMMDevice device = DefaultDevice();
            IAudioEndpointVolume vol = VolumeOf(device);
            try
            {
                float level;
                vol.GetMasterVolumeLevelScalar(out level);
                return (int)Math.Round(level * 100f);
            }
            finally { Marshal.ReleaseComObject(vol); Marshal.ReleaseComObject(device); }
        }

        public static void SetVolume(int percent)
        {
            float level = Math.Max(0, Math.Min(100, percent)) / 100f;
            IMMDevice device = DefaultDevice();
            IAudioEndpointVolume vol = VolumeOf(device);
            try
            {
                Guid ctx = Guid.Empty;
                vol.SetMasterVolumeLevelScalar(level, ref ctx);
            }
            finally { Marshal.ReleaseComObject(vol); Marshal.ReleaseComObject(device); }
        }

        public static bool GetMute()
        {
            IMMDevice device = DefaultDevice();
            IAudioEndpointVolume vol = VolumeOf(device);
            try
            {
                bool muted;
                vol.GetMute(out muted);
                return muted;
            }
            finally { Marshal.ReleaseComObject(vol); Marshal.ReleaseComObject(device); }
        }

        public static void SetMute(bool mute)
        {
            IMMDevice device = DefaultDevice();
            IAudioEndpointVolume vol = VolumeOf(device);
            try
            {
                Guid ctx = Guid.Empty;
                vol.SetMute(mute, ref ctx);
            }
            finally { Marshal.ReleaseComObject(vol); Marshal.ReleaseComObject(device); }
        }

        public static string GetDeviceName()
        {
            IMMDevice device = DefaultDevice();
            IPropertyStore store = null;
            try
            {
                device.OpenPropertyStore(0, out store);
                PropVariant pv;
                PropertyKey key = FriendlyName;
                store.GetValue(ref key, out pv);
                try
                {
                    return pv.pointerValue == IntPtr.Zero ? "" : Marshal.PtrToStringUni(pv.pointerValue);
                }
                finally { PropVariantClear(ref pv); }
            }
            finally
            {
                if (store != null) Marshal.ReleaseComObject(store);
                Marshal.ReleaseComObject(device);
            }
        }
    }
}
