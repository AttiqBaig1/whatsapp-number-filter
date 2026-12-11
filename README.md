# WhatsApp Number Filter

Check which phone numbers are on WhatsApp. Filter by country code (+1, +92, +65, ...), link your own WhatsApp by scanning a QR code, and export the results.

No password, no license, no expiry: it runs on your own computer.

## Install (one time)

1. Install **Node.js LTS** (version 20 or newer) from https://nodejs.org
2. Download this repo: green **Code** button → **Download ZIP** → extract it
   (or `git clone https://github.com/<your-username>/whatsapp-filter.git`)

## Run

- **Windows:** double-click `start.bat`. It installs everything the first time and opens the browser.
- **Mac / Linux:** run `./start.sh`, or `npm install` then `npm start`.

Then open **http://localhost:3000**

## Open it from anywhere (Cloudflare link, free)

- **Windows:** double-click `start-online.bat`.
  1. The first time, it downloads Cloudflare's `cloudflared.exe` and asks you to set a password.
  2. Then it prints a link like `https://something.trycloudflare.com`. Open it on any phone or computer.
  3. In the login box, type anything as the username and your password.
- Your computer must stay on with that window open. Closing it closes the link.
- The link changes every time you start it. For a fixed link, you need your own domain added to Cloudflare.
- To change the password, delete `password.txt`.

## How to use

1. Click **Connect / Show QR**. On your phone, open WhatsApp → **Settings → Linked Devices → Link a device**, then scan the QR.
2. Add country codes (or use the quick buttons). Leave it empty to check every number.
3. Paste numbers, one per line with the country code, or upload a `.txt` / `.csv` file.
4. Click **Check on WhatsApp**. Then copy or download the list of numbers that are on WhatsApp (TXT or CSV).

The login is saved in the `auth_session` folder, so you won't need to scan again next time. Click **Logout** to unlink.

## Notes

- Numbers are checked 25 at a time with a short pause between batches. Checking very large lists too fast can get a WhatsApp account restricted. Using a spare number is safer.
- This uses an unofficial WhatsApp Web library ([Baileys](https://github.com/WhiskeySockets/Baileys)), which is against WhatsApp's Terms of Service. Use it at your own risk.
- Accepted formats: `+65 9123 4567`, `0092-300-1234567`, `+1 (415) 555-1234`. Duplicates are removed automatically.
