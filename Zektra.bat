@echo off
:: 1. Pindah ke folder proyek Anda (UBAH JALUR INI SESUAI FOLDER PROYEK ANDA)
cd /d "D:\Kampus\Semester 8 (Proposal, Skrips-TA)\zektra"

:: 2. Jalankan npm run dev secara tersembunyi (Minimize)
start /MIN cmd /c "npm run dev"

:: 3. Tunggu 4 detik agar server lokal sempat menyala
timeout /t 4 /nobreak > NUL

:: 4. Buka Chrome dalam mode Aplikasi (Ganti jalur chrome.exe jika berbeda)
start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --app="http://localhost:3000" --use-secure-dns=1 --secure-dns-mode="secure" --secure-dns-templates="https://cloudflare-dns.com/dns-query"