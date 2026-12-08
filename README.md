# GSSSIETW — College Venue Booking & Event Management System

**Geetha Shishu Shikshana Sangha (R)**  
**Institute of Engineering and Technology for Women, Mysuru**

A complete, full-stack web application for managing campus venue bookings, events, participant registrations, QR attendance, feedback collection, and automatic certificate generation — built for three roles: **Admin**, **Teacher**, and **Student**.

---

## Tech Stack

| Layer        | Technology                                    |
|--------------|-----------------------------------------------|
| Frontend     | HTML5, CSS3, Vanilla JavaScript, Bootstrap 5  |
| Backend      | Node.js, Express.js                           |
| Database     | MongoDB, Mongoose                             |
| Auth         | JWT, bcryptjs, Role-based access control      |
| Email        | Nodemailer (SMTP / Gmail App Password)        |
| Documents    | PDFKit (Poster + Rules + Certificate PDF)     |
| Word Docs    | docx (Rules DOCX export)                      |
| QR Codes     | qrcode (auto-generated per event)             |
| File Uploads | Multer                                        |

---

## Project Structure

```
college-venue-event-system/
├── config/
│   └── db.js                   MongoDB connection
├── middleware/
│   ├── auth.js                 JWT protect + authorize
│   └── upload.js               Multer file upload
├── models/
│   ├── Admin.js
│   ├── Teacher.js
│   ├── Student.js
│   ├── Venue.js
│   ├── VenueBooking.js
│   ├── Event.js
│   ├── Registration.js
│   ├── Attendance.js
│   ├── Feedback.js
│   ├── Certificate.js
│   ├── Notification.js
│   └── Issue.js
├── routes/
│   ├── authRoutes.js           Login, register, verify email, reset password
│   ├── adminRoutes.js          Full admin CRUD APIs
│   ├── teacherRoutes.js        Venue booking, event management, attendance
│   ├── studentRoutes.js        Browse, register, QR scan, feedback, certificates
│   └── sharedRoutes.js         PDF/DOCX downloads, notifications, issues
├── utils/
│   ├── docGenerators.js        Poster PDF, Rules PDF/DOCX, Certificate PDF
│   ├── emailService.js         Nodemailer email sender
│   ├── notify.js               In-app notification helper
│   └── venueHelper.js          Real-time venue conflict detection
├── seed/
│   └── seed.js                 Sample GSSSIETW data for testing
├── public/
│   ├── index.html              Single-page application shell
│   ├── css/style.css           GSSSIETW brand design system
│   └── js/app.js               All frontend logic (vanilla JS)
├── uploads/                    Multer file uploads (auto-created)
├── .env.example                Environment variable template
├── package.json
├── server.js
└── README.md
```

---

## Prerequisites

- **Node.js** v18 or above
- **MongoDB** running locally on `mongodb://127.0.0.1:27017` (or update `MONGO_URI` in `.env`)

---

## Installation

### 1. Clone / Extract the project

```bash
cd college-venue-event-system
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment

```bash
cp .env.example .env
```

Open `.env` and update at minimum:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/gsssietw_event_db
JWT_SECRET=your_very_secret_key_here

# For real emails (optional — system works without it using console simulation):
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_college_gmail@gmail.com
SMTP_PASS=your_16_char_app_password
SMTP_FROM="GSSSIETW Event Portal <noreply@gsssietw.edu.in>"
```

> **Gmail App Password**: Go to `myaccount.google.com` → Security → 2-Step Verification → App Passwords → generate one for "Mail".

### 4. Seed the database

```bash
npm run seed
```

This creates sample admin, teachers, students, venues, events, and test registrations.

### 5. Start the server

```bash
# Development (auto-restart on file changes)
npm run dev

# Production
npm start
```

### 6. Open the application

```
http://localhost:5000
```

---

## Demo Login Credentials

| Role     | Email                                      | Password     |
|----------|--------------------------------------------|--------------|
| Admin    | `admin@gsssietw.edu.in`                   | `Admin@123`  |
| Teacher 1| `vidya.shetty@gsssietw.edu.in`            | `Teacher@123`|
| Teacher 2| `kavitha.nagaraj@gsssietw.edu.in`         | `Teacher@123`|
| Student 1| `bhavana.1gs22cs001@gsssietw.edu.in`      | `Student@123`|
| Student 2| `pooja.1gs22cs002@gsssietw.edu.in`        | `Student@123`|

> **Student 1** (Bhavana) is pre-seeded with attendance at the completed IoT Seminar event — log in and submit feedback immediately to test certificate generation.

---

## Complete Workflow

1. **Admin** logs in → adds venues and teacher accounts  
2. **Teacher** receives login credentials via email  
3. **Teacher** checks real-time venue availability → books a slot  
4. **Teacher** creates and publishes an event (auto-generates poster PDF, rules PDF, rules DOCX, and QR code)  
5. **Students** register on the portal → browse published events → register  
6. **Teacher** views registrations → shortlists / accepts students (email sent automatically)  
7. **Students** attend the event → scan the QR token to mark attendance  
8. **Teacher** can also mark attendance manually  
9. **Teacher** marks event as **Completed** → feedback emails sent to all present participants  
10. **Students** submit event feedback  
11. **Certificate auto-generated** — available for PDF download in student dashboard  
12. **Teacher** views feedback analytics → exports CSV  
13. **Admin** monitors all activity via analytics dashboard  

---

## Key Features

### Admin Dashboard
- Summary cards: venues, bookings, events, students, teachers
- 4 live Chart.js analytics charts
- Full teacher management with auto-generated credentials sent via email
- Venue CRUD with conflict-safe delete
- Approve/reject/cancel venue bookings
- Event monitoring with registration/attendance/feedback stats
- Student directory with activate/suspend control
- Issue resolution center

### Teacher Dashboard
- Real-time venue availability checker (conflict detection)
- One-click venue booking
- Full event creation form with auto-generated:
  - **Event Poster (PDF)** — GSSSIETW branded
  - **Rules Document (PDF + DOCX)** — downloadable
  - **Attendance QR Code** — unique per event
- Registration review: shortlist / accept / reject with auto-emails
- Manual + QR attendance management with audit log
- Feedback statistics with CSV export (own events only)

### Student Dashboard
- Browse and filter events (category, date, search)
- Register for events with real-time seat check
- QR token-based attendance check-in
- Certificate eligibility tracker (Registration → Shortlist → Attendance → Feedback)
- Feedback form (1-5 star ratings per dimension)
- Automatic certificate PDF generation on feedback completion
- Profile management, password reset, issues portal

---

## API Endpoints Summary

### Auth — `/api/auth`
| Method | Path | Description |
|--------|------|-------------|
| POST | `/login` | Unified login (admin/teacher/student) |
| POST | `/student/register` | Student self-registration |
| GET  | `/verify-email/:token` | Email verification |
| POST | `/forgot-password` | Request password reset token |
| POST | `/reset-password` | Reset with token |
| GET  | `/me` | Get current user profile |
| PUT  | `/student/profile` | Update student profile |

### Admin — `/api/admin` *(JWT required, admin role)*
| Method | Path | Description |
|--------|------|-------------|
| GET | `/overview` | Dashboard stats + chart data |
| GET/POST | `/teachers` | List / add teacher |
| PUT | `/teachers/:id` | Edit teacher / toggle active |
| GET/POST | `/venues` | List / add venue |
| PUT/DELETE | `/venues/:id` | Edit / delete venue |
| GET | `/bookings` | All venue bookings |
| PUT | `/bookings/:id/status` | Approve/reject/cancel booking |
| GET | `/events` | All events with stats |
| GET | `/students` | All students |
| PUT | `/students/:id/toggle-status` | Activate/suspend student |
| GET | `/issues` | All submitted issues |
| PUT | `/issues/:id` | Resolve issue + notify user |

### Teacher — `/api/teacher` *(JWT required, teacher role)*
| Method | Path | Description |
|--------|------|-------------|
| GET | `/overview` | Teacher dashboard stats |
| GET | `/venues` | Available venues |
| POST | `/venues/check-availability` | Real-time conflict check |
| GET/POST | `/bookings` | Booking schedule / create booking |
| GET/POST | `/events` | My events / create event |
| PUT | `/events/:id` | Edit event / change status |
| GET | `/events/:id/registrations` | View registrations |
| PUT | `/registrations/:id/status` | Shortlist/accept/reject |
| GET | `/events/:id/attendance` | Attendance list |
| POST | `/events/:id/attendance/manual` | Manual attendance mark |
| GET | `/events/:id/feedback` | Feedback report (own events only) |

### Student — `/api/student` *(JWT required, student role)*
| Method | Path | Description |
|--------|------|-------------|
| GET | `/overview` | Student dashboard data |
| GET | `/events` | Browse published events |
| POST | `/events/:id/register` | Register for event |
| POST | `/attendance/scan` | QR attendance check-in |
| POST | `/events/:id/feedback` | Submit feedback + generate certificate |

### Shared — `/api/shared` *(JWT required, any role)*
| Method | Path | Description |
|--------|------|-------------|
| GET | `/events/:id/poster` | Download event poster PDF |
| GET | `/events/:id/rules` | Download rules PDF or DOCX |
| GET | `/certificates/:certId/download` | Download certificate PDF |
| GET/PUT | `/notifications` | List / mark-read notifications |
| POST | `/issues` | Submit issue/complaint |
| GET | `/my-issues` | My submitted issues |

---

## Certificate Eligibility Rules

A certificate is generated **automatically** only when ALL four conditions are met:

1. ✅ Student has an **eligible registration** (Shortlisted or Accepted)
2. ✅ Student is **marked Present** (QR scan or manual)
3. ✅ The event is **marked Completed** by the organizer
4. ✅ Student **submits event feedback**

The certificate is locked until all conditions are satisfied.

---

## Email Notifications (Automated)

The system sends emails for:
- Teacher account creation (credentials)
- Student email verification
- Successful event registration
- Student shortlisting / acceptance / rejection
- Event cancellation
- Feedback request after event completion
- Certificate availability
- Issue resolution notification

> Without SMTP configured, all emails are logged to the console (simulation mode).

---

## Notes

- No React/Vue — pure HTML + CSS + Vanilla JS SPA
- All data is persisted in MongoDB (no dummy simulations)
- Role permissions are enforced on every backend route
- Venue double-booking is prevented server-side
- Feedback reports are restricted to the organizing teacher only
- Certificate downloads are restricted to the owning student
