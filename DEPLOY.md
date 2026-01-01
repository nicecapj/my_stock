# Deployment Guide (Google Cloud / VM)

Since we added a real backend (Node.js + Puppeteer) to crawl real-estate data, this application is no longer just a static site. It must be run as a Node.js server.

**GitHub Pages will no longer work** for the real-estate features because it cannot run the backend crawler.

## Deployment Steps on Google Cloud (Ubuntu/Debian)

### 1. Update Code
Pull the latest code from the repository:
```bash
git pull origin main
```

### 2. Install Dependencies
Install Node.js packages. This is critical for Puppeteer.
```bash
npm install
```

### 3. Build Frontend
Build the React application. This creates the `dist` folder which the backend will serve.
```bash
npm run build
```

### 4. Install System Dependencies (Linux Only)
Puppeteer (Chrome) runs on the server and requires specific system libraries to work on Linux. Run the helper script:
```bash
chmod +x install_puppeteer_deps.sh
./install_puppeteer_deps.sh
```
*Note: You may need to use `sudo` if prompted.*

### 5. Run the Application
Use `server.js` as the entry point. Do NOT use `serve -s dist`.

**Using PM2 (Recommended):**
First, delete any old process if exists:
```bash
pm2 delete app
```

Start the new server:
```bash
pm2 start server.js --name app
```

### 6. Verify
Check logs to ensure the server started and Puppeteer launched correctly:
```bash
pm2 logs app
```

The server runs on port 3000 by default. Ensure your Google Cloud Firewall allows traffic on this port (or sets up a reverse proxy like Nginx).

