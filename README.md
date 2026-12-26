# VidyaSetu SRMS — School Record Management System (Classes I–XII)

A complete, ready-to-use **full-stack School Management System** designed as a thoughtful gift for a school running **Classes 1 to 12**.  
Zero external database setup required — everything runs locally in a single SQLite file (`data/school.db`) and works smoothly on desktops, laptops, and tablets.

## Features Included

- **Dashboard Overview**: Live KPIs (active students, attendance rate, fee collection, staff count), Class I–XII enrollment bar chart, attendance trend, monthly collection chart, recent receipts, and upcoming exams.
- **Student Admissions & Records (Classes I–XII)**: Full search and filters by class/section/status, Science/Commerce/Arts streams for Classes XI–XII, admission form with auto-generated Admission & Roll numbers, detailed student profile modal, bulk end-of-year **Class Promotion** (Class XII graduates to Alumni), and CSV export.
- **Attendance Tracking**: Fast daily roll-call sheet (`P` / `A` / `L` / `E`) with **Mark All Present**, plus a **Monthly Register** matrix view with percentages and CSV export.
- **Examinations, Marks & Printable Report Cards**: Schedule exams, enter marks in a clean subject grid with absent toggles and live percentages, edit teacher remarks/conduct/promotion, and print A4 serif **Report Cards** (Save as PDF via browser print dialog) with school letterhead, class rank, attendance summary, and signatures.
- **Fees & Official Receipts**: Tiered fee structure (Primary, Middle, Secondary, Senior Secondary), bulk term invoice generator, student fee ledger & pending dues filter, partial/full payment recording (Cash, UPI, Bank Transfer, Cheque), CSV export, and **Printable Fee Receipts** with amount in words.
- **Teachers, Staff & Timetable**: Faculty directory with subjects, qualifications, class-teacher assignments, and salaries (admin only); weekly Mon–Sat Class I–XII timetable and **By Teacher** schedule view with automatic teacher double-booking alerts.
- **School Settings & One-Click Backup**: Customize school name, tagline, gift dedication note, principal name, address, phone, affiliation code, academic session, receipt/admission prefixes, and passing percentage — instantly reflected across every page, report card, and receipt. Includes one-click **SQLite `.db` backup download** and password management.

## Quick Start

```bash
npm install
npm run build
npm start
```

Open **http://localhost:3001** in your browser.

For development with live reload (API on `:3001`, Vite web UI on `:5173`):

```bash
npm run dev
```

## Demo Accounts (One-Click on Login Screen)

| Role | Username | Password | Access |
| :--- | :--- | :--- | :--- |
| **Principal / Admin** | `admin` | `admin123` | Full access (all modules, settings, backup, staff salaries) |
| **Teacher / Faculty** | `teacher` | `teacher123` | Students, attendance, marks entry, report cards, timetable |
| **Accountant** | `accountant` | `accounts123` | Fee ledger, term billing, payments & official receipts |

> Change these passwords anytime from **School Settings → Change Password**.

## Customizing for Your Teacher's School

1. Sign in as **Principal / Admin** (`admin` / `admin123`).
2. Open **School Settings**.
3. Update the **School Name**, **Tagline**, **Dedication Note**, **Principal Name**, **Address**, **Phone**, and **Board/Affiliation Code**.
4. Click **Save School Profile** — the login screen, dashboard, report cards, and fee receipts update immediately.

## Resetting Sample Data

You can reset the database back to fresh Class 1–12 sample data via **School Settings → Reset Sample Demo Data**, or from the terminal:

```bash
node server/seed.js --force
```
