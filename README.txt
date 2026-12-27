NEW LANKA HARDWARE - BILLING & INVENTORY SYSTEM
===============================================

Production-ready local store management, POS billing, inventory, purchasing,
annual Zakat stock valuation, and role-based access control powered by Python
(3.8+ standard library) and SQLite. No external packages or setup required.

HOW TO RUN
1. Open this folder in VS Code or double-click START-DEMO.bat.
2. Or run in terminal:
       py -3 run.py
   (or: python run.py)
3. Open in your browser:
       http://127.0.0.1:8766/
4. Keep the terminal window open while using the system. Press Ctrl+C to stop.

DEFAULT STAFF ACCOUNTS (Change passwords after first login!)
- Super Admin (Owner):  username `owner`     | password `admin123`
- Real Admin (Finance): username `realadmin` | password `real123`
- Admin (Operations):   username `manager`   | password `manager123`
- Cashier (POS):        username `cashier`   | password `cashier123`

DATA STORAGE
All products, sales, purchases, held bills, stock reports, users, and store
settings are persisted in SQLite at:
    data/new_lanka_hardware.db

Super Admin can also export/restore JSON backups from the Backup menu.
