# Install OrnaOS on Windows

## 1. Download the installer

1. Open the build run: https://github.com/Keval916/OrnaOS-jewellery/actions/runs/50802456122
2. Under **Artifacts**, download **OrnaOS-Windows-installer** and unzip it.
3. Run `OrnaOS-Setup-<version>.exe`. If Windows SmartScreen appears, choose **More info → Run anyway** (the build is not code-signed yet).
4. Finish the installer. Note the install folder it shows.

## 2. Set up the database (once per PC)

The setup script installs PostgreSQL 17 and Node.js LTS with winget, creates the `ornaos` database and creates the tables.

1. Open **Windows PowerShell as Administrator** (Start → type PowerShell → right-click → Run as administrator). Use the same Windows account you will use for OrnaOS.
2. Run the script from the install folder (replace the path with yours):

   ```
   powershell -ExecutionPolicy Bypass -File "C:\Users\<you>\AppData\Local\Programs\OrnaOS\resources\setup\setup-windows-install.ps1"
   ```

   If you installed for all users, the path is `C:\Program Files\OrnaOS\resources\setup\setup-windows-install.ps1`.
3. Wait for it to finish. It prints **OK** for each step. If PostgreSQL is already installed, it asks for the `postgres` password.
4. Write down the PostgreSQL password the script prints, if it prints one. Keep it somewhere safe.

## 3. Open OrnaOS

1. Close any open OrnaOS window, then open OrnaOS from the Start menu or desktop shortcut.
2. The first time, the app opens the **Setup** screen. Enter the company name, the owner name, an email and a password of at least 12 characters.
3. Sign in with that owner account.

## 4. Connect a scale (optional)

1. Go to **Hardware & Devices** and add the scale. Choose the connection (serial or network).
2. Press **Detect** for the port, then **Test connection**. The raw reply and the parsed weight appear.
3. Go to **Showroom → Smart Tagging** to weigh and tag items.

## If OrnaOS does not open

- A message box tells you what failed. The server log is at `%APPDATA%\OrnaOS\server.log`.
- **"Database not set up"**: run step 2 again.
- **Port 3000 in use**: close other programs that use port 3000 and open OrnaOS again.
- **winget not found**: install "App Installer" from the Microsoft Store, then run step 2 again.

Legal metrology rules apply before using a scale for commercial billing.
