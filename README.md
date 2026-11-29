# NEXUS — User Management System

A premium, fully offline user management web application built for a school project demonstration.

## How to Run

1. Open the `NEXUS/` folder on your USB drive or computer.
2. Double-click `index.html` to open it in any modern web browser.
3. No server, internet connection, or installation required.

## Features

- **Authentication** — Sign up and log in with separate account sessions.
- **Dashboard** — Live stats, recent users table, and activity log.
- **Add User** — Create user records with auto-generated IDs (NXU-YYYY-NNNN).
- **View Users** — Paginated table with sorting and row actions.
- **Edit User** — Select any user and update their details.
- **Delete User** — Remove users with a confirmation dialog.
- **Search** — Global sidebar search across name, email, phone, and User ID.
- **Dark Mode** — Toggle between light and dark themes.
- **Responsive** — Works on desktop, tablet, and mobile.
- **Account separation** — Each account only sees its own records.

## File Structure

```
NEXUS/
├── index.html   — Application markup
├── style.css    — All styles (light + dark mode, responsive)
├── script.js    — Full application logic
└── README.md    — This file
```

## Technology

- HTML5
- CSS3 (custom properties, grid, flexbox)
- Vanilla JavaScript (ES6+)
- Browser LocalStorage

## Notes

> This is a local demonstration application. It does not connect to any server or external service.
> All data is stored in your browser's LocalStorage and remains private to your browser.
> Do not store real personal information in this demo.

## Browser Compatibility

Works in all modern browsers: Chrome, Firefox, Edge, Safari.
Recommended: Chrome or Edge for best compatibility when running from a USB drive.

