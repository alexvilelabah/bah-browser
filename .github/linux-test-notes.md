## Linux build (x64), still marked experimental

Tested on Ubuntu 26.04 running under WSL, not yet on a physical Linux machine.

### Install

**Ubuntu, Debian, Mint:** download the `.deb` and open it, or:

```bash
sudo apt install ./Bah-*-amd64.deb
```

**Other distros:** download the `.AppImage`, then:

```bash
chmod +x Bah-*.AppImage
./Bah-*.AppImage
```

It no longer needs FUSE 2. If an AppImage closes right away on Ubuntu 24.04 or newer, use the `.deb`: that system blocks the browser sandbox for AppImages.

### Tested and working

- The AI agent: opening sites, typing, clicking, answering questions
- YouTube playback, and playing a song from the chat
- Downloading videos (MP4) and music (MP3)
- **Voice conversation** in English, Portuguese and Spanish: talk to the AI, interrupt it, give it orders. It runs on your computer, on the CPU. Click the sound wave button next to Send; the first time it downloads the voice (about 1 GB, or 0.8 GB for the light one)

### Not available on Linux yet

- **Read aloud** needs a system voice (`speech-dispatcher` plus a voice such as `espeak-ng`).
- **Automatic updates** are Windows only. Download the new version to update.

### Not tested yet

The microphone button for dictation, saved passwords, Netflix, and 3D pages. If something breaks, please open an issue and say which distro you use.
