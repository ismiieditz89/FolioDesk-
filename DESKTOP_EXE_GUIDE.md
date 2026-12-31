# Packaging FolioDesk as a Free Windows `.exe`

FolioDesk is pre-configured to compile into two ready-to-share Windows executables:
- `FolioDesk-1.0.0-nsis.exe` (Windows installer with desktop shortcut & file-type associations)
- `FolioDesk-1.0.0-portable.exe` (single portable `.exe` anyone can open directly without installing)

## Easiest method: Automatic GitHub build (No software to install)

1. Click the **Push to GitHub** button in chat to connect and sync this project to a GitHub repository.
2. GitHub Actions automatically runs `.github/workflows/build-exe.yml` on a Windows runner the moment the code lands on `main`.
3. Open your GitHub repository → **Actions** tab → click the latest **Build FolioDesk Windows .exe** run → scroll down to **Artifacts** → download **FolioDesk-Windows-EXE** (a `.zip` containing both `.exe` files).
4. Optional: Push a git tag like `v1.0.0` and GitHub will also attach both `.exe` files straight to a public **Releases** page so anyone can download them free with one click!

## Build locally on a Windows PC

```powershell
npm install --legacy-peer-deps
npm install --save-dev electron electron-builder --legacy-peer-deps
npm run build:electron
npx electron-builder --win nsis portable --config electron-builder.json
```

Both compiled `.exe` files will appear inside the `release/` folder.
