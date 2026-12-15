const PDFDocument = require('pdfkit');
const path = require('path');
const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } = require('docx');
const fs = require('fs');

const COLLEGE_NAME  = process.env.COLLEGE_NAME || 'GSSSIETW';
const COLLEGE_FULL  = 'Geetha Shishu Shikshana Sangha (R)';
const COLLEGE_INST  = 'Institute of Engineering and Technology for Women';
const LOGO_PATH        = path.join(__dirname, '..', 'public', 'images', 'logo.png');
const LETTERHEAD_PATH  = path.join(__dirname, '..', 'public', 'images', 'letterhead.png');
const COLLEGE_SHORT = 'GSSSIETW';

// Keep these for the Poster & Certificate which use colour
const COLOR_PRIMARY = '#7B1FA2';
const COLOR_ACCENT  = '#E53935';
const COLOR_DARK    = '#4A148C';
const COLOR_GOLD    = '#F57F17';
const COLOR_WHITE   = '#FFFFFF';
const COLOR_LIGHT   = '#F3E5F5';

// Shared helper
const cleanText = (str) => String(str || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();

/**
 * Draws the official GSSSIETW letterhead.
 * If letterhead.png exists → places it as a full-width image (pixel-perfect).
 * Otherwise → falls back to drawn version.
 * Returns the Y coordinate to start body content from.
 */
const drawOfficialLetterhead = (doc) => {
  const W  = 595.28;
  const LH = 160; // letterhead image height on the page

  if (fs.existsSync(LETTERHEAD_PATH)) {
    // Place the saved letterhead image spanning the full page width
    doc.image(LETTERHEAD_PATH, 0, 0, { width: W, height: LH });
    return LH + 14; // body starts below the image
  }

  // ---- Fallback: drawn letterhead ----
  const logoSz = 68;
  const headerH = 150;
  const bm = 30;

  doc.rect(bm, 18, W - bm * 2, headerH).lineWidth(1.5).strokeColor('#000000').stroke();
  try { doc.image(LOGO_PATH, bm + 5, 22, { width: logoSz, height: logoSz }); } catch (_) {}
  try { doc.image(LOGO_PATH, W - bm - logoSz - 5, 22, { width: logoSz, height: logoSz }); } catch (_) {}

  const cx = bm + logoSz + 8;
  const cw = W - bm * 2 - logoSz * 2 - 16;

  doc.fillColor('#C62828').fontSize(11).font('Helvetica-Bold')
     .text('Geetha Shishu Shikshana Sangha (R)', cx, 24, { width: cw, align: 'center' });
  doc.fillColor('#000000').fontSize(8).font('Helvetica')
     .text('Siddhartha Nagar, Mysuru - 570011', cx, 39, { width: cw, align: 'center' });
  doc.fillColor('#1565C0').fontSize(7.5).font('Helvetica')
     .text('A UNIT OF SRI SHARADA PEETHAM, SRINGERI', cx, 51, { width: cw, align: 'center' });

  doc.rect(bm + 1, 62, W - bm * 2 - 2, 44).fill('#C62828');
  doc.fillColor('#FFFFFF').fontSize(26).font('Helvetica-Bold')
     .text('GSSS', bm + 8, 65, { lineBreak: false });
  doc.fillColor('#FFFFFF').fontSize(13).font('Helvetica-Bold')
     .text('  INSTITUTE OF ENGINEERING', bm + 8, 65, { lineBreak: false });
  doc.fillColor('#FFFFFF').fontSize(13).font('Helvetica-Bold')
     .text('AND TECHNOLOGY FOR WOMEN', bm + 8, 83, { width: W - bm * 2 - 16, align: 'center' });

  doc.fillColor('#000000').fontSize(8).font('Helvetica-Bold')
     .text('KRS ROAD, METAGALLI  |  MYSURU - 570 016  |  KARNATAKA  |  INDIA',
           bm + 1, 109, { width: W - bm * 2 - 2, align: 'center' });

  doc.rect(bm + 1, 120, W - bm * 2 - 2, 16).fill('#F5F5F5');
  doc.fillColor('#000000').fontSize(6.8).font('Helvetica')
     .text(
       '\u260E 0821-2581304, 4257304 / 2977306    \u2706 0821-2581305    \u2709 gsssengg@gmail.com, principal@gsss.edu.in    \u{1F310} www.gsssietw.ac.in',
       bm + 4, 124, { width: W - bm * 2 - 8, align: 'center' }
     );
  doc.rect(bm, 18, W - bm * 2, headerH).lineWidth(1.5).strokeColor('#000000').stroke();

  return 18 + headerH + 12;
};



/**
 * Generates an attractive Event Poster PDF stream â€” GSSSIETW branded with real logo
 */
const generateEventPosterPDF = (event, venue, res) => {
  const doc = new PDFDocument({ size: 'A4', margin: 0 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Poster-${event.title.replace(/[^a-z0-9]/gi, '_')}.pdf"`);
  doc.pipe(res);

  // Helper: strip \r and control chars that render as garbage in PDFKit
  const clean = (str) => String(str || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();

  const W = 595.28;

  // ---- HEADER BACKGROUND ----
  doc.rect(0, 0, W, 230).fill(COLOR_DARK);
  doc.rect(0, 230, W, 10).fill(COLOR_ACCENT);

  // ---- LOGO (real image, top-left) ----
  try {
    doc.image(LOGO_PATH, 28, 18, { width: 80, height: 80 });
  } catch (_) {
    // Fallback text if image unreadable
    doc.fillColor(COLOR_GOLD).fontSize(22).font('Helvetica-Bold').text('GSSS', 28, 32);
  }

  // ---- COLLEGE TEXT (right of logo) ----
  doc.fillColor('#CE93D8').fontSize(9).font('Helvetica-Bold')
     .text('GEETHA SHISHU SHIKSHANA SANGHA (R)', 120, 22, { width: W - 148 });
  doc.fillColor(COLOR_GOLD).fontSize(21).font('Helvetica-Bold')
     .text('GSSSIETW', 120, 36, { width: W - 148 });
  doc.fillColor('#E1BEE7').fontSize(8.5).font('Helvetica')
     .text('INSTITUTE OF ENGINEERING AND TECHNOLOGY FOR WOMEN', 120, 64, { width: W - 148 });

  doc.moveTo(28, 112).lineTo(W - 28, 112).lineWidth(0.5).strokeColor(COLOR_GOLD).stroke();

  // ---- PRESENTS ----
  doc.fillColor('#B39DDB').fontSize(10).font('Helvetica')
     .text('P R E S E N T S', 30, 122, { align: 'center', width: W - 60 });

  // ---- CATEGORY BADGE ----
  doc.roundedRect(W / 2 - 60, 142, 120, 22, 11).fill(COLOR_GOLD);
  doc.fillColor(COLOR_DARK).fontSize(9).font('Helvetica-Bold')
     .text(clean(event.category).toUpperCase(), W / 2 - 60, 148, { align: 'center', width: 120 });

  // ---- EVENT TITLE ----
  doc.fillColor(COLOR_WHITE).fontSize(24).font('Helvetica-Bold')
     .text(clean(event.title), 30, 178, { align: 'center', width: W - 60 });

  // ---- BODY ----
  let curY = 262;

  doc.fillColor(COLOR_DARK).fontSize(13).font('Helvetica-Bold').text('ABOUT THE EVENT', 50, curY);
  doc.moveTo(50, curY + 18).lineTo(200, curY + 18).lineWidth(2).strokeColor(COLOR_ACCENT).stroke();
  curY += 26;

  const descH = Math.min(70, doc.heightOfString(clean(event.description), { width: W - 100 }));
  doc.fillColor('#37474F').fontSize(10.5).font('Helvetica')
     .text(clean(event.description), 50, curY, { width: W - 100, align: 'justify', lineGap: 3, height: 72 });
  curY += descH + 18;

  // ---- DETAILS BOX ----
  const boxH = 182;
  doc.roundedRect(50, curY, W - 100, boxH, 10).fillAndStroke(COLOR_LIGHT, '#CE93D8');
  doc.fillColor(COLOR_DARK).fontSize(11).font('Helvetica-Bold').text('EVENT DETAILS', 70, curY + 14);

  const details = [
    ['Date',          clean(event.eventDate)],
    ['Time',          `${clean(event.startTime)} - ${clean(event.endTime)}`],
    ['Venue',         `${venue ? clean(venue.name) : 'Campus Venue'}, ${venue ? clean(venue.location) : 'GSSSIETW'}`],
    ['Organizer',     clean(event.organizerName)],
    ['Coordinator',   clean(event.facultyCoordinator)],
    ['Eligibility',   clean(event.eligibilityCriteria)],
    ['Reg. Deadline', clean(event.registrationDeadline)]
  ];
  let dY = curY + 36;
  details.forEach(([label, val]) => {
    doc.fillColor(COLOR_PRIMARY).fontSize(9.5).font('Helvetica-Bold').text(label, 70, dY, { width: 115 });
    doc.fillColor('#212121').fontSize(9.5).font('Helvetica').text(String(val), 192, dY, { width: W - 242 });
    dY += 18;
  });

  // ---- HOW TO REGISTER ----
  const regY = curY + boxH + 12;
  doc.roundedRect(50, regY, W - 100, 90, 8).fill('#EDE7F6');
  doc.fillColor(COLOR_DARK).fontSize(11).font('Helvetica-Bold').text('HOW TO REGISTER', 70, regY + 12);
  doc.fillColor('#4A148C').fontSize(9.5).font('Helvetica').text(
    '1. Log in to the GSSSIETW Event Portal with your Student USN & Password.\n' +
    '2. Navigate to "Browse Events", find this event, and click Register before the deadline.\n' +
    '3. Carry your College ID Card on event day and scan the QR Code for attendance.',
    70, regY + 30, { width: W - 140, lineGap: 3 }
  );

  // ---- FOOTER ----
  doc.rect(0, 762, W, 80).fill('#1A237E');

  // Small logo repeat in footer
  try {
    doc.image(LOGO_PATH, 18, 772, { width: 36, height: 36 });
  } catch (_) {}

  doc.fillColor(COLOR_GOLD).fontSize(9).font('Helvetica-Bold')
     .text('For Queries & Contact:', 60, 770, { align: 'center', width: W - 80 });
  doc.fillColor('#E8EAF6').fontSize(10).font('Helvetica')
     .text(clean(event.contactInfo), 60, 785, { align: 'center', width: W - 80 });
  doc.fillColor('#7986CB').fontSize(8).font('Helvetica')
     .text('GSSSIETW | Mysuru, Karnataka | www.gsssietw.edu.in', 60, 804, { align: 'center', width: W - 80 });

  doc.end();
};

/**
/**
 * Generates Event Rules Document in PDF format â€” official GSSSIETW letterhead
 */
const generateEventRulesPDF = (event, venue, res) => {
  const doc = new PDFDocument({ size: 'A4', margin: 0 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Rules-${event.title.replace(/[^a-z0-9]/gi, '_')}.pdf"`);
  doc.pipe(res);

  const clean = cleanText;
  const W = 595.28;
  const LM = 50; // left margin for body text

  // ---- OFFICIAL LETTERHEAD ----
  let curY = drawOfficialLetterhead(doc);

  // ---- DEPARTMENT LINE ----
  curY += 10;
  doc.fillColor('#212121').fontSize(11).font('Helvetica-Bold')
     .text('DEPARTMENT OF  ' + (event.department || '_________________________'),
           0, curY, { width: W, align: 'center' });
  curY = doc.y + 10;

  // ---- DOCUMENT TITLE ----
  doc.fillColor('#212121').fontSize(14).font('Helvetica-Bold')
     .text('EVENT GUIDELINES & RULEBOOK', 0, curY, { width: W, align: 'center' });
  curY = doc.y + 6;

  // Underline
  const lineW = 260;
  doc.moveTo((W - lineW) / 2, curY).lineTo((W + lineW) / 2, curY)
     .lineWidth(1.5).strokeColor('#333333').stroke();
  curY += 14;

  // ---- EVENT META ----
  const metaItems = [
    ['Event Name', clean(event.title)],
    ['Date & Time', `${event.eventDate}   |   ${event.startTime} - ${event.endTime}`],
    ['Venue', venue ? `${venue.name}, ${venue.location}` : 'Campus Venue, GSSSIETW'],
    ['Reporting Time', clean(event.reportingTime)],
    ['Organizer', clean(event.organizerName)],
    ['Coordinator', clean(event.facultyCoordinator)],
    ['Eligibility', clean(event.eligibilityCriteria)]
  ];

  metaItems.forEach(([label, val]) => {
    doc.fillColor('#212121').fontSize(10.5).font('Helvetica-Bold')
       .text(`${label}:`, LM, curY, { continued: true, width: 130 });
    doc.font('Helvetica').fillColor('#212121')
       .text(`  ${val}`, { width: W - LM * 2 - 130 });
    curY = doc.y + 2;
  });

  curY += 8;
  doc.moveTo(LM, curY).lineTo(W - LM, curY).lineWidth(0.8).strokeColor('#BDBDBD').stroke();
  curY += 12;
  doc.y = curY;

  // ---- SECTIONS ----
  const addSection = (num, heading, content) => {
    if (doc.y > 720) { doc.addPage(); doc.y = 50; }
    doc.fillColor('#C62828').fontSize(11).font('Helvetica-Bold')
       .text(`${num}.  ${heading}`, LM, doc.y, { width: W - LM * 2 });
    const ly = doc.y + 3;
    doc.moveTo(LM, ly).lineTo(W - LM, ly).lineWidth(0.6).strokeColor('#E0E0E0').stroke();
    doc.moveDown(0.4);
    doc.fillColor('#212121').fontSize(10.5).font('Helvetica')
       .text(clean(content), LM, doc.y, { width: W - LM * 2, lineGap: 3, paragraphGap: 2 });
    doc.moveDown(0.8);
  };

  addSection('1', 'GENERAL INSTRUCTIONS',
    'All participants must register through the official GSSSIETW Student Portal prior to the registration deadline. ' +
    'Entry on the event day is strictly subject to registration shortlisting/approval by the organizing faculty.');
  addSection('2', 'ELIGIBILITY CRITERIA', event.eligibilityCriteria);
  addSection('3', 'PARTICIPATION RULES', event.rules);
  addSection('4', 'ATTENDANCE REQUIREMENTS',
    'Participants must scan the official Event QR Code displayed at the venue during the active attendance window. ' +
    '100% session attendance is mandatory to qualify for the participation certificate.');
  addSection('5', 'CODE OF CONDUCT', event.codeOfConduct);
  addSection('6', 'ORGANIZER CONTACT DETAILS', event.contactInfo);

  // ---- FOOTER ----
  doc.moveDown(1.5);
  doc.moveTo(LM, doc.y).lineTo(W - LM, doc.y).lineWidth(0.8).strokeColor('#BDBDBD').stroke();
  doc.moveDown(0.5);
  doc.fillColor('#78909C').fontSize(8.5).font('Helvetica')
     .text(`${COLLEGE_SHORT}  |  ${COLLEGE_INST}  |  Mysuru - 570 016, Karnataka`, 0, doc.y, { width: W, align: 'center' });

  doc.end();
};

/**
 * Generates Event Rules Document in DOCX (Word) format â€” GSSSIETW branded
 */
const generateEventRulesDOCX = async (event, venue, res) => {
  const doc = new Document({
    sections: [{
      properties: {},
      children: [
        new Paragraph({
          children: [new TextRun({ text: COLLEGE_SHORT, bold: true, size: 36, color: '7B1FA2' })],
          alignment: AlignmentType.CENTER,
          spacing: { after: 80 }
        }),
        new Paragraph({
          children: [new TextRun({ text: COLLEGE_INST.toUpperCase(), size: 20, color: '4A148C' })],
          alignment: AlignmentType.CENTER,
          spacing: { after: 80 }
        }),
        new Paragraph({
          children: [new TextRun({ text: 'OFFICIAL EVENT RULES & GUIDELINES', size: 18, color: '757575' })],
          alignment: AlignmentType.CENTER,
          spacing: { after: 320 }
        }),
        new Paragraph({
          children: [new TextRun({ text: `Event Title: ${event.title}`, bold: true, size: 28, color: '4A148C' })],
          spacing: { after: 160 }
        }),
        new Paragraph({ children: [new TextRun({ text: `Date & Time: ${event.eventDate}  (${event.startTime} â€“ ${event.endTime})` })], spacing: { after: 80 } }),
        new Paragraph({ children: [new TextRun({ text: `Venue: ${venue ? `${venue.name} â€“ ${venue.location}` : 'Campus Venue, GSSSIETW'}` })], spacing: { after: 80 } }),
        new Paragraph({ children: [new TextRun({ text: `Reporting Time: ${event.reportingTime}` })], spacing: { after: 80 } }),
        new Paragraph({ children: [new TextRun({ text: `Organizer: ${event.organizerName}   |   Faculty Coordinator: ${event.facultyCoordinator}` })], spacing: { after: 320 } }),

        new Paragraph({ text: '1.  General Instructions', heading: HeadingLevel.HEADING_2 }),
        new Paragraph({
          children: [new TextRun({
            text: 'All participants must register via the GSSSIETW Event Portal before the deadline. Valid college ID card is mandatory at the venue.'
          })],
          spacing: { after: 240 }
        }),

        new Paragraph({ text: '2.  Eligibility Criteria', heading: HeadingLevel.HEADING_2 }),
        new Paragraph({ children: [new TextRun({ text: event.eligibilityCriteria })], spacing: { after: 240 } }),

        new Paragraph({ text: '3.  Event Participation Rules', heading: HeadingLevel.HEADING_2 }),
        new Paragraph({ children: [new TextRun({ text: event.rules })], spacing: { after: 240 } }),

        new Paragraph({ text: '4.  Attendance & Certification Policy', heading: HeadingLevel.HEADING_2 }),
        new Paragraph({
          children: [new TextRun({
            text: 'Participants must record attendance via the Event QR Code during the event session and complete post-event feedback to unlock their GSSSIETW digital participation certificate.'
          })],
          spacing: { after: 240 }
        }),

        new Paragraph({ text: '5.  Code of Conduct', heading: HeadingLevel.HEADING_2 }),
        new Paragraph({ children: [new TextRun({ text: event.codeOfConduct })], spacing: { after: 240 } }),

        new Paragraph({ text: '6.  Organizer Contact Details', heading: HeadingLevel.HEADING_2 }),
        new Paragraph({ children: [new TextRun({ text: event.contactInfo })], spacing: { after: 320 } }),

        new Paragraph({
          children: [new TextRun({ text: `${COLLEGE_SHORT}  |  ${COLLEGE_INST}  |  Mysuru, Karnataka`, color: '9E9E9E', size: 16 })],
          alignment: AlignmentType.CENTER
        })
      ]
    }]
  });

  const buffer = await Packer.toBuffer(doc);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  res.setHeader('Content-Disposition', `attachment; filename="Rules-${event.title.replace(/[^a-z0-9]/gi, '_')}.docx"`);
  res.send(buffer);
};

/**
 * Generates Landscape Certificate PDF â€” GSSSIETW branded with real logo
 */
const generateCertificatePDF = (cert, res) => {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Certificate-${cert.certificateId}.pdf"`);
  doc.pipe(res);

  // Helper: strip \r and control chars
  const clean = (str) => String(str || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();

  const W = 841.89;
  const H = 595.28;

  // ---- BACKGROUND ----
  doc.rect(0, 0, W, H).fill('#FDF8FF');

  // Outer border
  doc.rect(20, 20, W - 40, H - 40).lineWidth(5).strokeColor(COLOR_PRIMARY).stroke();
  // Inner border
  doc.rect(32, 32, W - 64, H - 64).lineWidth(1.5).strokeColor(COLOR_GOLD).stroke();

  // ---- HEADER STRIP ----
  doc.rect(20, 20, W - 40, 105).fill(COLOR_DARK);

  // Logo in header (left side)
  try {
    doc.image(LOGO_PATH, 36, 28, { width: 86, height: 86 });
  } catch (_) {}

  // College name text (right of logo)
  doc.fillColor(COLOR_GOLD).fontSize(26).font('Helvetica-Bold')
     .text('GSSSIETW', 136, 32, { width: W - 180 });
  doc.fillColor('#E1BEE7').fontSize(10).font('Helvetica')
     .text('GEETHA SHISHU SHIKSHANA SANGHA (R)', 136, 64, { width: W - 180 });
  doc.fillColor('#CE93D8').fontSize(9).font('Helvetica')
     .text('INSTITUTE OF ENGINEERING AND TECHNOLOGY FOR WOMEN  |  MYSURU, KARNATAKA', 136, 82, { width: W - 180 });

  // ---- CERTIFICATE TITLE ----
  doc.fillColor(COLOR_ACCENT).fontSize(32).font('Helvetica-Bold')
     .text('CERTIFICATE OF PARTICIPATION', 50, 148, { align: 'center', width: W - 100 });

  // Decorative line
  const lineY = 192;
  doc.moveTo(180, lineY).lineTo(W - 180, lineY).lineWidth(1.5).strokeColor('#CE93D8').stroke();

  // ---- BODY TEXT ----
  doc.fillColor('#546E7A').fontSize(14).font('Helvetica')
     .text('This is to proudly certify that', 50, 208, { align: 'center', width: W - 100 });

  doc.fillColor(COLOR_DARK).fontSize(32).font('Helvetica-Bold')
     .text(clean(cert.studentName).toUpperCase(), 50, 234, { align: 'center', width: W - 100 });

  // USN pill
  doc.roundedRect(W / 2 - 90, 278, 180, 26, 13).fill(COLOR_PRIMARY);
  doc.fillColor(COLOR_WHITE).fontSize(12).font('Helvetica-Bold')
     .text(`USN: ${clean(cert.usn)}`, W / 2 - 90, 284, { align: 'center', width: 180 });

  doc.fillColor('#455A64').fontSize(14).font('Helvetica')
     .text('has successfully participated in', 50, 320, { align: 'center', width: W - 100 });

  doc.fillColor(COLOR_PRIMARY).fontSize(22).font('Helvetica-Bold')
     .text(`"${clean(cert.eventName)}"`, 50, 345, { align: 'center', width: W - 100 });

  doc.fillColor('#455A64').fontSize(13).font('Helvetica')
     .text(`conducted on  ${clean(cert.eventDate)}  at GSSSIETW Campus.`, 50, 380, { align: 'center', width: W - 100 });

  // ---- SIGNATURES ----
  const sigY = 452;

  // Left signature
  doc.moveTo(90, sigY).lineTo(265, sigY).lineWidth(1).strokeColor('#90A4AE').stroke();
  doc.fillColor(COLOR_DARK).fontSize(11).font('Helvetica-Bold')
     .text(clean(cert.coordinatorName), 90, sigY + 7, { width: 175, align: 'center' });
  doc.fillColor('#78909C').fontSize(9.5).font('Helvetica')
     .text('Faculty Coordinator', 90, sigY + 25, { width: 175, align: 'center' });

  // Centre seal with real logo
  try {
    doc.circle(W / 2, sigY + 12, 42).lineWidth(2.5).strokeColor(COLOR_GOLD).stroke();
    doc.circle(W / 2, sigY + 12, 36).lineWidth(1).strokeColor(COLOR_ACCENT).stroke();
    doc.image(LOGO_PATH, W / 2 - 26, sigY - 15, { width: 52, height: 52 });
  } catch (_) {
    doc.circle(W / 2, sigY + 10, 38).lineWidth(2.5).strokeColor(COLOR_GOLD).stroke();
    doc.fillColor(COLOR_GOLD).fontSize(9).font('Helvetica-Bold')
       .text('GSSSIETW', W / 2 - 25, sigY - 2, { width: 50, align: 'center' });
    doc.fillColor(COLOR_ACCENT).fontSize(7).font('Helvetica')
       .text('VERIFIED', W / 2 - 20, sigY + 12, { width: 40, align: 'center' });
  }

  // Right signature
  doc.moveTo(W - 265, sigY).lineTo(W - 90, sigY).lineWidth(1).strokeColor('#90A4AE').stroke();
  doc.fillColor(COLOR_DARK).fontSize(11).font('Helvetica-Bold')
     .text('Principal / Dean', W - 265, sigY + 7, { width: 175, align: 'center' });
  doc.fillColor('#78909C').fontSize(9.5).font('Helvetica')
     .text('GSSSIETW', W - 265, sigY + 25, { width: 175, align: 'center' });

  // ---- FOOTER ----
  const footerY = H - 62;
  doc.moveTo(50, footerY).lineTo(W - 50, footerY).lineWidth(0.8).strokeColor('#CE93D8').stroke();
  const issuedStr = new Date(cert.issueDate).toISOString().split('T')[0];
  doc.fillColor('#90A4AE').fontSize(9.5).font('Helvetica')
     .text(
       `Certificate ID: ${cert.certificateId}   |   Issue Date: ${issuedStr}   |   GSSSIETW Event Management Portal`,
       50, footerY + 10, { align: 'center', width: W - 100 }
     );

  doc.end();
};

/**
 * Generates Feedback Report PDF â€” official GSSSIETW letterhead
 */
const generateFeedbackReportPDF = (event, feedbacks, summary, res) => {
  const doc = new PDFDocument({ size: 'A4', margin: 0 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Feedback-${event.title.replace(/[^a-z0-9]/gi, '_')}.pdf"`);
  doc.pipe(res);

  const clean = cleanText;
  const W  = 595.28;
  const LM = 50;

  // ---- OFFICIAL LETTERHEAD ----
  drawOfficialLetterhead(doc);

  // ---- DEPARTMENT ----
  let curY = 182;
  doc.fillColor('#212121').fontSize(11).font('Helvetica-Bold')
     .text('DEPARTMENT OF  ' + (event.department || '_________________________'),
           0, curY, { width: W, align: 'center' });
  curY = doc.y + 10;

  // ---- DOCUMENT TITLE ----
  doc.fillColor('#212121').fontSize(14).font('Helvetica-Bold')
     .text('EVENT FEEDBACK REPORT', 0, curY, { width: W, align: 'center' });
  curY = doc.y + 6;
  const lineW = 240;
  doc.moveTo((W - lineW) / 2, curY).lineTo((W + lineW) / 2, curY)
     .lineWidth(1.5).strokeColor('#333333').stroke();
  curY += 14;

  // ---- EVENT META ----
  const metaItems = [
    ['Event Name',    clean(event.title)],
    ['Date & Time',   `${event.eventDate}   |   ${event.startTime} - ${event.endTime}`],
    ['Organizer',     clean(event.organizerName)],
    ['Coordinator',   clean(event.facultyCoordinator)],
    ['Total Responses', String(feedbacks.length)]
  ];
  metaItems.forEach(([label, val]) => {
    doc.fillColor('#212121').fontSize(10.5).font('Helvetica-Bold')
       .text(`${label}:`, LM, curY, { continued: true, width: 130 });
    doc.font('Helvetica').fillColor('#212121').text(`  ${val}`, { width: W - LM * 2 - 130 });
    curY = doc.y + 2;
  });

  curY += 8;
  doc.moveTo(LM, curY).lineTo(W - LM, curY).lineWidth(0.8).strokeColor('#BDBDBD').stroke();
  curY += 12;

  // ---- AVERAGE RATINGS BOX ----
  const ratings = [
    ['Overall',      summary.overallRating],
    ['Organization', summary.organizationRating],
    ['Content',      summary.contentQuality],
    ['Speaker',      summary.speakerRating],
    ['Venue',        summary.venueRating]
  ];
  const boxH = 54;
  doc.rect(LM, curY, W - LM * 2, boxH).fillAndStroke('#FFF3E0', '#E0E0E0');
  doc.fillColor('#C62828').fontSize(9).font('Helvetica-Bold')
     .text('AVERAGE RATINGS', LM, curY + 6, { width: W - LM * 2, align: 'center' });
  const colW2 = (W - LM * 2) / ratings.length;
  ratings.forEach(([label, val], i) => {
    const cx = LM + i * colW2;
    doc.fillColor('#212121').fontSize(13).font('Helvetica-Bold')
       .text(String(val), cx, curY + 20, { width: colW2, align: 'center' });
    doc.fillColor('#78909C').fontSize(7.5).font('Helvetica')
       .text(label, cx, curY + 36, { width: colW2, align: 'center' });
  });
  curY += boxH + 14;

  // ---- TABLE HEADER ----
  doc.fillColor('#C62828').fontSize(10.5).font('Helvetica-Bold')
     .text('INDIVIDUAL RESPONSES', LM, curY);
  curY = doc.y + 5;
  doc.moveTo(LM, curY).lineTo(W - LM, curY).lineWidth(0.6).strokeColor('#E0E0E0').stroke();
  curY += 8;

  // Column definitions
  const cols  = [100, 72, 26, 26, 26, 26, 26, W - LM * 2 - 302];
  const heads = ['Student Name', 'USN', 'Ovr', 'Org', 'Cnt', 'Spk', 'Vnu', 'Comments'];
  const colX  = [LM];
  cols.forEach((w, i) => { if (i < cols.length - 1) colX.push(colX[i] + cols[i]); });

  // Header row
  doc.rect(LM, curY, W - LM * 2, 16).fill('#EEEEEE');
  heads.forEach((h, i) => {
    doc.fillColor('#212121').fontSize(7.5).font('Helvetica-Bold')
       .text(h, colX[i] + 2, curY + 4, { width: cols[i] - 4, lineBreak: false, ellipsis: true });
  });
  curY += 18;

  // Data rows
  feedbacks.forEach((f, idx) => {
    if (curY > 760) {
      doc.addPage();
      curY = 50;
      // repeat header on new page
      doc.rect(LM, curY, W - LM * 2, 16).fill('#EEEEEE');
      heads.forEach((h, i) => {
        doc.fillColor('#212121').fontSize(7.5).font('Helvetica-Bold')
           .text(h, colX[i] + 2, curY + 4, { width: cols[i] - 4, lineBreak: false });
      });
      curY += 18;
    }

    const rowH = 20;
    if (idx % 2 === 0) doc.rect(LM, curY, W - LM * 2, rowH).fill('#FAFAFA');
    const rowData = [
      clean(f.student?.fullName || '-'),
      clean(f.student?.usn || '-'),
      String(f.overallRating || '-'),
      String(f.organizationRating || '-'),
      String(f.contentQuality || '-'),
      String(f.speakerRating || '-'),
      String(f.venueRating || '-'),
      clean([f.comments, f.suggestions ? `(${f.suggestions})` : ''].filter(Boolean).join(' '))
    ];
    rowData.forEach((val, i) => {
      doc.fillColor('#212121').fontSize(8).font('Helvetica')
         .text(val, colX[i] + 2, curY + 5, { width: cols[i] - 4, height: rowH - 6, lineBreak: false, ellipsis: true });
    });
    doc.moveTo(LM, curY + rowH).lineTo(W - LM, curY + rowH).lineWidth(0.3).strokeColor('#E0E0E0').stroke();
    curY += rowH;
  });

  // ---- FOOTER ----
  doc.moveDown(2);
  doc.moveTo(LM, doc.y).lineTo(W - LM, doc.y).lineWidth(0.8).strokeColor('#BDBDBD').stroke();
  doc.moveDown(0.5);
  doc.fillColor('#78909C').fontSize(8.5).font('Helvetica')
     .text(`${COLLEGE_SHORT}  |  ${COLLEGE_INST}  |  Mysuru - 570 016, Karnataka`, 0, doc.y, { width: W, align: 'center' });

  doc.end();
};

const generateAdminFeedbackReportPDF = (report, res) => {
   const doc = new PDFDocument({ size: 'A4', margin: 0 });
   res.setHeader('Content-Type', 'application/pdf');
   res.setHeader('Content-Disposition', 'attachment; filename="GSSSIETW-Teacher-Feedback-Report.pdf"');
   doc.pipe(res);

   const W = 595.28;
   const LM = 50;
   drawOfficialLetterhead(doc);

   let curY = 182;
   doc.fillColor('#212121').fontSize(14).font('Helvetica-Bold')
       .text('TEACHER FEEDBACK REPORT', 0, curY, { width: W, align: 'center' });
   curY = doc.y + 10;

   const selectedEvent = report.events.find(event => String(event._id) === report.filters.eventId);
   const filterLabel = [
      `Event: ${cleanText(selectedEvent?.title || 'All events')}`,
      report.filters.fromDate ? `From: ${report.filters.fromDate}` : '',
      report.filters.toDate ? `To: ${report.filters.toDate}` : ''
   ].filter(Boolean).join('  |  ');
   doc.fillColor('#424242').fontSize(9).font('Helvetica')
       .text(filterLabel, LM, curY, { width: W - LM * 2, align: 'center' });
   curY = doc.y + 10;

   doc.fillColor('#212121').fontSize(10).font('Helvetica-Bold')
       .text(`Responses: ${report.summary.totalResponses}   |   Events represented: ${report.summary.eventCount}`, LM, curY);
   curY = doc.y + 7;
   const ratingFields = [
      ['Overall', 'overallRating'], ['Organization', 'organizationRating'], ['Content', 'contentQuality'],
      ['Speaker', 'speakerRating'], ['Venue', 'venueRating']
   ];
   const ratingWidth = (W - LM * 2) / ratingFields.length;
   ratingFields.forEach(([label, field], index) => {
      const x = LM + index * ratingWidth;
      doc.fillColor('#C62828').fontSize(8).font('Helvetica-Bold')
          .text(label, x, curY, { width: ratingWidth, align: 'center' });
      doc.fillColor('#212121').fontSize(11).font('Helvetica-Bold')
          .text(String(report.summary.averages[field]), x, curY + 12, { width: ratingWidth, align: 'center' });
   });
   curY += 34;

   const widths = [75, 50, 68, 45, 22, 22, 22, 22, 22, 147];
   const headings = ['Event', 'Submitted', 'Student', 'USN', 'Ovr', 'Org', 'Cnt', 'Spk', 'Vnu', 'Comments'];
   const tableWidth = widths.reduce((sum, width) => sum + width, 0);
   const drawTableHeader = () => {
      doc.rect(LM, curY, tableWidth, 18).fill('#EEEEEE');
      let x = LM;
      headings.forEach((heading, index) => {
         doc.fillColor('#212121').fontSize(7).font('Helvetica-Bold')
             .text(heading, x + 2, curY + 5, { width: widths[index] - 4, lineBreak: false, ellipsis: true });
         x += widths[index];
      });
      curY += 18;
   };
   drawTableHeader();

   report.feedbacks.forEach((feedback, index) => {
      if (curY > 750) {
         doc.addPage();
         curY = 42;
         drawTableHeader();
      }
      const comments = [feedback.comments, feedback.suggestions].filter(Boolean).join(' | ');
      const values = [
         cleanText(feedback.event?.title || '-'),
         feedback.createdAt ? new Date(feedback.createdAt).toISOString().slice(0, 10) : '-',
         cleanText(feedback.student?.fullName || '-'),
         cleanText(feedback.student?.usn || '-'),
         String(feedback.overallRating ?? '-'),
         String(feedback.organizationRating ?? '-'),
         String(feedback.contentQuality ?? '-'),
         String(feedback.speakerRating ?? '-'),
         String(feedback.venueRating ?? '-'),
         cleanText(comments || '-')
      ];
      if (index % 2 === 0) doc.rect(LM, curY, tableWidth, 24).fill('#FAFAFA');
      let x = LM;
      values.forEach((value, cellIndex) => {
         doc.fillColor('#212121').fontSize(6.5).font('Helvetica')
             .text(value, x + 2, curY + 7, { width: widths[cellIndex] - 4, lineBreak: false, ellipsis: true });
         x += widths[cellIndex];
      });
      doc.moveTo(LM, curY + 24).lineTo(LM + tableWidth, curY + 24)
          .lineWidth(0.3).strokeColor('#E0E0E0').stroke();
      curY += 24;
   });

   if (!report.feedbacks.length) {
      doc.fillColor('#616161').fontSize(9).font('Helvetica')
          .text('No feedback responses match the selected filters.', LM, curY + 8, { width: tableWidth, align: 'center' });
   }
   doc.end();
};

const generateAdminEventReportPDF = (report, res) => {
   const doc = new PDFDocument({ size: 'A4', margin: 0 });
   res.setHeader('Content-Type', 'application/pdf');
   res.setHeader('Content-Disposition', 'attachment; filename="GSSSIETW-Teacher-Event-Report.pdf"');
   doc.pipe(res);

   const W = 595.28;
   const LM = 50;
   const contentWidth = W - LM * 2;
   drawOfficialLetterhead(doc);

   let curY = 182;
   doc.fillColor('#212121').fontSize(14).font('Helvetica-Bold')
       .text('EVENT REPORT', 0, curY, { width: W, align: 'center' });
   curY = doc.y + 10;

   const filterLabel = [
      `Department: ${cleanText(report.filters.department || 'All departments')}`,
      report.filters.fromDate ? `From: ${report.filters.fromDate}` : '',
      report.filters.toDate ? `To: ${report.filters.toDate}` : ''
   ].filter(Boolean).join('  |  ');
   doc.fillColor('#424242').fontSize(9).font('Helvetica')
       .text(filterLabel, LM, curY, { width: contentWidth, align: 'center' });
   curY = doc.y + 10;
   doc.fillColor('#212121').fontSize(9).font('Helvetica-Bold')
       .text(`Events: ${report.summary.totalEvents}   |   Registrations: ${report.summary.registrationCount}   |   Present: ${report.summary.presentCount}   |   Absent: ${report.summary.absentCount}   |   Attendance among marked: ${report.summary.attendanceRate}%`, LM, curY, { width: contentWidth });
   curY = doc.y + 14;

   report.events.forEach(event => {
      const title = cleanText(event.title || 'Untitled event');
      const description = cleanText(event.description || 'No event description recorded.');
      const venue = event.venue ? `${event.venue.name || ''}${event.venue.location ? `, ${event.venue.location}` : ''}` : 'Not recorded';
      const organizer = event.organizerName || event.createdBy?.name || 'Not recorded';
      const metadata = [
         `Date: ${event.eventDate || 'Not recorded'}    Department: ${event.department || 'Not specified'}`,
         `Venue: ${venue}`,
         `Organizer: ${organizer}    Faculty Coordinator: ${event.facultyCoordinator || 'Not recorded'}`,
         `Status: ${event.status || 'Not recorded'}    Category: ${event.category || 'Not recorded'}`
      ];
      const blockHeight = 24 + metadata.length * 13 + 142;
      if (curY + blockHeight > 760) {
         doc.addPage();
         curY = 42;
      }

      doc.fillColor('#C62828').fontSize(11).font('Helvetica-Bold')
          .text(title, LM, curY, { width: contentWidth });
      curY = doc.y + 4;
      metadata.forEach(line => {
         doc.fillColor('#212121').fontSize(8.5).font('Helvetica')
             .text(cleanText(line), LM, curY, { width: contentWidth });
         curY = doc.y + 2;
      });
      doc.fillColor('#212121').fontSize(8.5).font('Helvetica-Bold').text('Event Description', LM, curY + 2);
      curY = doc.y + 2;
      doc.font('Helvetica').text(description, LM, curY, { width: contentWidth - 8, height: 90, ellipsis: true, lineGap: 2 });
      curY = doc.y + 4;

      doc.rect(LM, curY, contentWidth, 32).fillAndStroke('#F5F5F5', '#E0E0E0');
      const statLabels = [
         ['Registrations', event.stats.registrationCount], ['Present', event.stats.presentCount],
         ['Absent', event.stats.absentCount], ['Attendance marked', event.stats.attendanceRecordCount],
         ['Attendance rate', `${event.stats.attendanceRate}%`]
      ];
      const statWidth = contentWidth / statLabels.length;
      statLabels.forEach(([label, value], index) => {
         const x = LM + index * statWidth;
         doc.fillColor('#616161').fontSize(7).font('Helvetica')
             .text(label, x + 2, curY + 5, { width: statWidth - 4, align: 'center' });
         doc.fillColor('#212121').fontSize(9).font('Helvetica-Bold')
             .text(String(value), x + 2, curY + 16, { width: statWidth - 4, align: 'center' });
      });
      curY += 42;
      doc.moveTo(LM, curY).lineTo(W - LM, curY).lineWidth(0.5).strokeColor('#BDBDBD').stroke();
      curY += 12;
   });

   if (!report.events.length) {
      doc.fillColor('#616161').fontSize(9).font('Helvetica')
          .text('No events match the selected filters.', LM, curY + 8, { width: contentWidth, align: 'center' });
   }
   doc.end();
};

module.exports = {
  generateEventPosterPDF,
  generateEventRulesPDF,
  generateEventRulesDOCX,
  generateCertificatePDF,
  generateFeedbackReportPDF,
  generateAdminFeedbackReportPDF,
  generateAdminEventReportPDF
};
