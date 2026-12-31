const PDFDocument = require('pdfkit');
const path = require('path');
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  Footer,
  ImageRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle
} = require('docx');
const fs = require('fs');
const Teacher = require('../models/Teacher');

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

const RULES_HEADING_PATTERN = /^(?:event description|round details|how it works|round\s+\d+\b.*|general instructions|eligibility criteria|participation rules|attendance requirements|code of conduct|organizer contact details)$/i;

const splitRulesLines = (rules) => cleanText(rules)
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean);

const isRulesHeading = (line) => (
  RULES_HEADING_PATTERN.test(line) ||
  (/^[A-Z][A-Z0-9 &/()-]+$/.test(line) && line.length <= 60)
);

const formatRulesValue = (value) => cleanText(value) || 'Not specified';

const coordinatorList = (event, type) => {
  const key = type === 'faculty' ? 'facultyCoordinators' : 'studentCoordinators';
  const saved = Array.isArray(event[key]) ? event[key] : [];
  if (saved.length) {
    return saved
      .map(({ name, phone }) => ({ name: cleanText(name), phone: cleanText(phone) }))
      .filter(({ name, phone }) => name && phone);
  }
  const name = type === 'faculty' ? event.facultyCoordinator : event.coordinatorName;
  const phone = type === 'faculty' ? event.organizerName : event.coordinatorPhone;
  return name && phone ? [{ name: cleanText(name), phone: cleanText(phone) }] : [];
};

const coordinatorText = (event, type) => {
  const entries = coordinatorList(event, type);
  return entries.length
    ? entries.map((item, index) => `${entries.length > 1 ? `${index + 1}. ` : ''}${item.name} - ${item.phone}`).join('\n')
    : 'Not specified';
};

const splitRuleLabel = (line) => {
  const match = line.match(/^([A-Za-z][A-Za-z &/-]{1,30}):\s*(.+)$/);
  return match ? { label: match[1], value: match[2] } : null;
};

/**
 * Draws the official GSSSIETW letterhead.
 * If letterhead.png exists ? places it as a full-width image (pixel-perfect).
 * Otherwise ? falls back to drawn version.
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
 * Generates an attractive Event Poster PDF stream — GSSSIETW branded with real logo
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
 * Generates Event Rules Document in PDF format — official GSSSIETW letterhead
 */
const generateEventRulesPDF = (event, venue, res) => {
  const doc = new PDFDocument({ size: 'A4', margin: 0 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Rules-${event.title.replace(/[^a-z0-9]/gi, '_')}.pdf"`);
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  doc.pipe(res);

  const W = 595.28;
  const H = 841.89;
  const LM = 52;
  const RIGHT = W - LM;
  const LETTERHEAD_HEIGHT = 135;
  const BODY_TOP = LETTERHEAD_HEIGHT + 24;

  const drawPageChrome = (includeLetterhead = false) => {
    doc.rect(0, 0, W, H).fill('#FFFFFF');
    if (includeLetterhead && fs.existsSync(LETTERHEAD_PATH)) {
      doc.image(LETTERHEAD_PATH, 0, 0, { width: W, height: LETTERHEAD_HEIGHT });
    } else if (includeLetterhead) {
      drawOfficialLetterhead(doc);
    }
    doc.moveTo(LM, H - 34).lineTo(RIGHT, H - 34).lineWidth(0.6).strokeColor('#BDBDBD').stroke();
    doc.fillColor('#666666').font('Helvetica').fontSize(7.5)
      .text(`${COLLEGE_SHORT} | ${COLLEGE_INST} | Mysuru - 570 016`, LM, H - 27, {
        width: RIGHT - LM,
        align: 'center'
      });
  };

  const ensureRoom = (height) => {
    if (doc.y + height <= H - 48) return;
    doc.addPage();
    drawPageChrome();
    doc.y = LM;
  };

  const drawSectionHeading = (text) => {
    ensureRoom(34);
    doc.fillColor('#8B1E3F').font('Helvetica-Bold').fontSize(11)
      .text(text.toUpperCase(), LM, doc.y, { width: RIGHT - LM });
    const headingBottom = doc.y + 3;
    doc.moveTo(LM, headingBottom).lineTo(RIGHT, headingBottom)
      .lineWidth(1).strokeColor('#8B1E3F').stroke();
    doc.y = headingBottom + 8;
  };

  drawPageChrome(true);
  doc.y = BODY_TOP;

  doc.fillColor('#202020').font('Helvetica-Bold').fontSize(15)
    .text(formatRulesValue(event.title).toUpperCase(), LM, doc.y, {
      width: RIGHT - LM,
      align: 'center'
    });
  doc.fillColor('#8B1E3F').font('Helvetica-Bold').fontSize(10)
    .text('EVENT GUIDELINES & RULEBOOK', LM, doc.y + 5, {
      width: RIGHT - LM,
      align: 'center'
    });
  doc.y += 24;

  doc.fillColor('#555555').font('Helvetica-Bold').fontSize(9)
    .text(formatRulesValue(event.department).toUpperCase(), LM, doc.y, {
      width: RIGHT - LM,
      align: 'center'
    });
  doc.y += 12;

  const metaItems = [
    ['Date & Time', `${formatRulesValue(event.eventDate)} | ${formatRulesValue(event.startTime)} - ${formatRulesValue(event.endTime)}`],
    ['Venue & Reporting', venue
      ? `${formatRulesValue(venue.name)}, ${formatRulesValue(venue.location)} | ${formatRulesValue(event.reportingTime)}`
      : `Campus Venue, GSSSIETW | ${formatRulesValue(event.reportingTime)}`],
    ['Faculty Coordinator', coordinatorText(event, 'faculty')],
    ['Student Coordinator', coordinatorText(event, 'student')],
    ['Eligibility', formatRulesValue(event.eligibilityCriteria)]
  ];

  const boxX = LM;
  const boxW = RIGHT - LM;
  const labelW = 126;
  const valueW = boxW - labelW - 20;
  const rowHeights = metaItems.map(([, value]) => Math.max(
    22,
    doc.heightOfString(value, { width: valueW, font: 'Helvetica', fontSize: 8.5 }) + 12
  ));
  const tableH = rowHeights.reduce((total, height) => total + height, 0);
  ensureRoom(tableH + 24);
  doc.rect(boxX, doc.y, boxW, tableH).lineWidth(0.6).strokeColor('#D5D5D5').stroke();

  let rowY = doc.y;
  metaItems.forEach(([label, value], index) => {
    const rowH = rowHeights[index];
    if (index > 0) {
      doc.moveTo(boxX, rowY).lineTo(RIGHT, rowY).lineWidth(0.4).strokeColor('#E2E2E2').stroke();
    }
    doc.rect(boxX, rowY, labelW, rowH).fill('#F6F1F3');
    doc.fillColor('#8B1E3F').font('Helvetica-Bold').fontSize(8)
      .text(label.toUpperCase(), boxX + 8, rowY + 6, { width: labelW - 16 });
    doc.fillColor('#222222').font('Helvetica').fontSize(8.5)
      .text(value, boxX + labelW + 10, rowY + 6, {
        width: valueW,
        lineGap: 1
      });
    rowY += rowH;
  });
  doc.y = rowY + 10;

  if (cleanText(event.description) && !/\bEvent Description\b/i.test(event.rules)) {
    drawSectionHeading('Event Description');
    doc.fillColor('#222222').font('Helvetica').fontSize(9.5)
      .text(cleanText(event.description), LM, doc.y, {
        width: RIGHT - LM,
        lineGap: 2,
        paragraphGap: 6
      });
    doc.y += 2;
  }

  drawSectionHeading('Event Rules & Instructions');
  for (const line of splitRulesLines(event.rules)) {
    if (isRulesHeading(line)) {
      drawSectionHeading(line);
      continue;
    }

    const label = splitRuleLabel(line);
    if (label) {
      ensureRoom(30);
      doc.fillColor('#8B1E3F').font('Helvetica-Bold').fontSize(9.5)
        .text(`${label.label}:`, LM, doc.y, { width: 112 });
      doc.fillColor('#222222').font('Helvetica').fontSize(9.5)
        .text(label.value, LM + 116, doc.y - 12, {
          width: RIGHT - LM - 116,
          lineGap: 2,
          paragraphGap: 5
        });
      doc.y += 4;
      continue;
    }

    const numbered = line.match(/^(\d+[.)])\s*(.+)$/);
    const text = numbered ? numbered[2] : line;
    const indent = numbered ? 18 : 0;
    ensureRoom(32);
    doc.fillColor('#222222').font('Helvetica').fontSize(9.5)
      .text(numbered ? `${numbered[1]}  ${text}` : text, LM + indent, doc.y, {
        width: RIGHT - LM - indent,
        lineGap: 2,
        paragraphGap: 5
      });
    doc.y += 4;
  }

  if (event.codeOfConduct || event.contactInfo) {
    drawSectionHeading('Additional Information');
    const details = [
      ['Code of Conduct', event.codeOfConduct],
      ['Contact', event.contactInfo]
    ].filter(([, value]) => cleanText(value));

    for (const [label, value] of details) {
      ensureRoom(36);
      doc.fillColor('#8B1E3F').font('Helvetica-Bold').fontSize(9.5)
        .text(`${label}:`, LM, doc.y, { width: 112 });
      doc.fillColor('#222222').font('Helvetica').fontSize(9.5)
        .text(cleanText(value), LM + 116, doc.y - 12, {
          width: RIGHT - LM - 116,
          lineGap: 2,
          paragraphGap: 6
        });
      doc.y += 5;
    }
  }

  doc.end();
};

/**
 * Generates Event Rules Document in DOCX (Word) format — GSSSIETW branded
 */
const generateEventRulesDOCX = async (event, venue, res) => {
  const letterhead = fs.readFileSync(LETTERHEAD_PATH);
  const border = { style: BorderStyle.SINGLE, size: 1, color: 'D5D5D5' };
  const metaItems = [
    ['Date & Time', `${formatRulesValue(event.eventDate)} | ${formatRulesValue(event.startTime)} - ${formatRulesValue(event.endTime)}`],
    ['Venue & Reporting', venue
      ? `${formatRulesValue(venue.name)}, ${formatRulesValue(venue.location)} | ${formatRulesValue(event.reportingTime)}`
      : `Campus Venue, GSSSIETW | ${formatRulesValue(event.reportingTime)}`],
    ['Faculty Coordinator', coordinatorText(event, 'faculty')],
    ['Student Coordinator', coordinatorText(event, 'student')],
    ['Eligibility', formatRulesValue(event.eligibilityCriteria)]
  ];

  const heading = (text) => new Paragraph({
    heading: HeadingLevel.HEADING_2,
    children: [new TextRun({ text: text.toUpperCase(), bold: true, color: '8B1E3F', size: 22 })],
    spacing: { before: 220, after: 100 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '8B1E3F', space: 6 } }
  });

  const body = (text) => new Paragraph({
    children: [new TextRun({ text, size: 20, color: '222222' })],
    spacing: { after: 120, line: 320 },
    alignment: AlignmentType.JUSTIFIED
  });

  const metaTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: border,
      bottom: border,
      left: border,
      right: border,
      insideHorizontal: border,
      insideVertical: border
    },
    rows: metaItems.map(([label, value]) => new TableRow({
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
        new Paragraph({ children: [new TextRun({ text: `Date & Time: ${event.eventDate}  (${event.startTime} – ${event.endTime})` })], spacing: { after: 80 } }),
        new Paragraph({ children: [new TextRun({ text: `Venue: ${venue ? `${venue.name} – ${venue.location}` : 'Campus Venue, GSSSIETW'}` })], spacing: { after: 80 } }),
        new Paragraph({ children: [new TextRun({ text: `Reporting Time: ${event.reportingTime}` })], spacing: { after: 80 } }),
        new Paragraph({ children: [new TextRun({ text: `Organizer: ${event.organizerName}   |   Faculty Coordinator: ${event.facultyCoordinator}` })], spacing: { after: 320 } }),

        new Paragraph({ text: '1.  General Instructions', heading: HeadingLevel.HEADING_2 }),
        new Paragraph({
          children: [new TextRun({
            text: 'All participants must register via the GSSSIETW Event Portal before the deadline. Valid college ID card is mandatory at the venue.'
          })],
          spacing: { after: 240 }
        }),
        new TableCell({
          width: { size: 77, type: WidthType.PERCENTAGE },
          margins: { top: 100, bottom: 100, left: 120, right: 120 },
          children: [new Paragraph({
            children: [new TextRun({ text: value, size: 18, color: '222222' })]
          })]
        })
      ]
    }))
  });

  const content = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 180 },
      children: [new ImageRun({
        data: letterhead,
        transformation: { width: 620, height: 141 }
      })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 70 },
      children: [new TextRun({
        text: formatRulesValue(event.title).toUpperCase(),
        bold: true,
        size: 30,
        color: '202020'
      })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 70 },
      children: [new TextRun({
        text: 'EVENT GUIDELINES & RULEBOOK',
        bold: true,
        size: 21,
        color: '8B1E3F'
      })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 220 },
      children: [new TextRun({
        text: formatRulesValue(event.department).toUpperCase(),
        bold: true,
        size: 18,
        color: '555555'
      })]
    }),
    metaTable,
  ];

  if (cleanText(event.description) && !/\bEvent Description\b/i.test(event.rules)) {
    content.push(heading('Event Description'), body(cleanText(event.description)));
  }

  content.push(heading('Event Rules & Instructions'));

  for (const line of splitRulesLines(event.rules)) {
    if (isRulesHeading(line)) {
      content.push(heading(line));
      continue;
    }

    const label = splitRuleLabel(line);
    if (label) {
      content.push(new Paragraph({
        children: [
          new TextRun({ text: `${label.label}: `, bold: true, color: '8B1E3F', size: 20 }),
          new TextRun({ text: label.value, size: 20, color: '222222' })
        ],
        spacing: { after: 100, line: 320 }
      }));
      continue;
    }

    const numbered = line.match(/^(\d+[.)])\s*(.+)$/);
    content.push(new Paragraph({
      children: [new TextRun({
        text: numbered ? `${numbered[1]}  ${numbered[2]}` : line,
        size: 20,
        color: '222222'
      })],
      indent: numbered ? { left: 360, hanging: 240 } : undefined,
      spacing: { after: 110, line: 320 },
      alignment: AlignmentType.JUSTIFIED
    }));
  }

  if (event.codeOfConduct || event.contactInfo) {
    content.push(heading('Additional Information'));
    if (cleanText(event.codeOfConduct)) {
      content.push(body(`Code of Conduct: ${cleanText(event.codeOfConduct)}`));
    }
    if (cleanText(event.contactInfo)) {
      content.push(body(`Contact: ${cleanText(event.contactInfo)}`));
    }
  }

  const doc = new Document({
    sections: [{
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 360, right: 360, bottom: 850, left: 360, footer: 120 }
        }
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'BDBDBD', space: 6 } },
            children: [new TextRun({
              text: `${COLLEGE_SHORT} | ${COLLEGE_INST} | Mysuru - 570 016`,
              size: 15,
              color: '666666'
            })]
          })]
        })
      },
      children: content
    }]
  });

  const buffer = await Packer.toBuffer(doc);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  res.setHeader('Content-Disposition', `attachment; filename="Rules-${event.title.replace(/[^a-z0-9]/gi, '_')}.docx"`);
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.send(buffer);
};

/**
 * Generates Landscape Certificate PDF — GSSSIETW branded with real logo
 */


const generateCertificatePDF = async (cert, res) => {
  const event = cert.event || {};
  const eventName = String(event.title || cert.eventName || 'Event').trim();
  const department = String(event.department || '').trim();
  const category = String(event.category || '').toLowerCase();

  const W = 841.89;
  const H = 595.28;
  const SCALE = W / 1176;
  const px = (value) => value * SCALE;

  const templateDir = path.join(
    __dirname, '..', 'assets', 'certificates', 'templates'
  );

  const signatureDir = path.join(
    __dirname, '..', 'assets', 'certificates',
    'signatures', 'processed'
  );



  // Select certificate template based on event category.
  const technicalCategories = [
    'technical',
    'seminar',
    'workshop',
    'guest lecture',
    'non-technical',
    'non technical'
  ];

  const culturalCategories = ['cultural', 'sports'];

  const competitionCategories = [
    'hackathon',
    'competition',
    'competitions'
  ];

  const isTechnical = technicalCategories.includes(category);

  let templateName;

  if (technicalCategories.includes(category)) {
    templateName = 'tech.jpeg';
 } else if (culturalCategories.includes(category)) {
  templateName = 'simple1_clean.png';
} else if (competitionCategories.includes(category)) {
  templateName = 'simple2_clean.png';
} else {
    templateName = 'simple3_clean.png';
  }

  const templatePath = path.join(templateDir, templateName);

  if (!fs.existsSync(templatePath)) {
    throw new Error(`Certificate template not found: ${templatePath}`);
  }



  // Normalize department names so abbreviations and full names match.
  const getDepartmentKey = (value) => {
    const normalized = String(value || '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

    if (/information science/.test(normalized) || normalized === 'ise') return 'ISE';
    if (/computer science/.test(normalized) || normalized === 'cse') return 'CSE';
   if (/electrical/.test(normalized) || normalized === 'eee') return 'EEE';
if (/electronics/.test(normalized) || normalized === 'ece') return 'ECE';
    if (/chem/.test(normalized)) return 'CHEM';
    if (/phys/.test(normalized)) return 'PHY';

    return normalized.replace(/\s+/g, ' ').toUpperCase();
  };

  const normalizedEventDepartment = department.toLowerCase().trim();

  const isCollegeWide =
    !department ||
    normalizedEventDepartment === 'all departments' ||
    normalizedEventDepartment === 'college wide' ||
    normalizedEventDepartment === 'college-wide';

  let departmentCode = isCollegeWide
    ? 'ALL DEPARTMENTS'
    : getDepartmentKey(department);

  let hodPath = null;

  // Find the active HOD of the event's department.
  // The event organizer does not need to be the HOD.
  if (!isCollegeWide) {
    const activeTeachers = await Teacher.find({
      isActive: true
    }).select('department designation').lean();

    const hod = activeTeachers.find((teacher) => {
      const designation = String(teacher.designation || '')
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/[.,]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const isHOD =
        /\bhod\b/.test(designation) ||
        /\bhead of (the )?department\b/.test(designation) ||
        /\bprofessor and head\b/.test(designation);

      return (
        isHOD &&
        getDepartmentKey(teacher.department) === departmentCode
      );
    });

    if (hod) {
  const signatureFiles = {
    ISE: 'ISEhod.png',
    CSE: 'CSEhod.png',
    EEE: 'EEEhod.png',
    ECE: 'ECEhod.png',
    CHEM: 'Chemhod.png',
    PHY: 'Physhod.png'
  };

      const signatureFile = signatureFiles[departmentCode];

      if (signatureFile) {
        const processedPath = path.join(signatureDir, signatureFile);
        const originalPath = path.join(
  __dirname, '..', 'assets', 'certificates',
  'signatures', signatureFile.replace('.png', '.jpeg')
);

        if (fs.existsSync(processedPath)) {
          hodPath = processedPath;
        } else if (fs.existsSync(originalPath)) {
          hodPath = originalPath;
        }
      }
    }
  }

  const collegeHeadPath = path.join(
  signatureDir, 'clgHEAD.png'
);
const principalPath = path.join(signatureDir, 'princi.png');
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: 0
  });


  const studentName = String(cert.studentName || 'Student').trim();
  const usn = String(cert.usn || '').trim();

  const organizer = String(
    event.organizerName || event.coordinatorName || department || 'GSSSIETW'
  ).trim();

  const dateValue = event.eventDate || cert.eventDate;
  let eventDate = '';

  if (dateValue) {
    const parsedDate = new Date(dateValue);

    eventDate = !Number.isNaN(parsedDate.getTime())
      ? parsedDate.toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'long',
          year: 'numeric'
        })
      : String(dateValue);
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="Certificate-${cert.usn || 'Student'}.pdf"`
  );

  doc.pipe(res);

  // Original template artwork.
  doc.image(templatePath, 0, 0, {
    width: W,
    height: H
  });

  // Cover only the printed placeholder text.
  // The original decorative artwork, labels and seal remain.
  const coverPlaceholder = (x, y, width, height) => {
  doc
    .rect(px(x), px(y), px(width), px(height))
    .fill(
      isTechnical
        ? '#F6F5F0'
        : ['cultural', 'sports'].includes(category)
          ? '#F9F7E8'
          : '#FBF6E9'
    );
};

  // Draw a single line of centered text, shrinking it if necessary.
  const drawField = (
    value,
    x,
    y,
    width,
    height,
    options = {}
  ) => {
    if (!value) return;

    const text = String(value);
    const font = options.font || 'Times-Roman';
    const color = options.color || '#172F4A';

    let fontSize = options.fontSize || 20;
    const minFontSize = options.minFontSize || 9;
    const maxWidth = px(width);

    doc.font(font).fontSize(fontSize);

    while (
      doc.widthOfString(text) > maxWidth &&
      fontSize > minFontSize
    ) {
      fontSize -= 0.5;
      doc.fontSize(fontSize);
    }

    const textHeight = doc.currentLineHeight();

    doc
      .font(font)
      .fontSize(fontSize)
      .fillColor(color)
      .text(text, px(x), px(y) + (px(height) - textHeight) / 2, {
        width: maxWidth,
        align: 'center',
        lineBreak: false
      });
  };

  /*
   * SIMPLE2 TEMPLATE
   * Coordinates are measured against the 1176 x 832 artwork.
   */

  if (!isTechnical) {
        const isCulturalOrSports = ['cultural', 'sports'].includes(category);

    // Student name.
if (isCulturalOrSports) {

  // Student name - slightly smaller
  drawField(studentName, 300, 398, 576, 48, {
    font: 'Times-Bold',
    fontSize: 24,
    minFontSize: 18,
    color: '#173452'
  });

  // USN - display below student name
  drawField(`USN: ${usn}`, 440, 450, 296, 38, {
    font: 'Times-Roman',
    fontSize: 17,
    minFontSize: 12,
    color: '#172F4A'
  });

  // Replace the original [EVENT_NAME] text.

// USN - slightly higher to improve spacing
drawField(`USN: ${usn}`, 350, 445, 476, 32, {
  font: 'Times-Roman',
  fontSize: 15,
  minFontSize: 12,
  color: '#172F4A'
});

  drawField(eventName, 300, 532, 576, 38, {
  font: 'Times-Bold',
  fontSize: 22,
  minFontSize: 12,
  color: '#173452'
});

} else if (category === 'other') {

  // New Other certificate template
  drawField(studentName, 300, 405, 576, 50, {
  font: 'Times-Bold',
  fontSize: 30,
  minFontSize: 18,
  color: '#173452'
});

drawField(`USN: ${usn}`, 350, 452, 476, 32, {
  font: 'Times-Roman',
  fontSize: 17,
  minFontSize: 12,
  color: '#172F4A'
});

  drawField(eventName, 300, 505, 576, 45, {
    font: 'Times-Bold',
    fontSize: 23,
    minFontSize: 12,
    color: '#173452'
  });

} else {

  // Existing positions for other templates
  coverPlaceholder(350, 398, 476, 60);

  drawField(studentName, 350, 398, 476, 60, {
    font: 'Times-Bold',
    fontSize: 32,
    minFontSize: 18,
    color: '#173452'
  });

  coverPlaceholder(440, 464, 296, 34);

  drawField(`USN: ${usn}`, 440, 464, 296, 34, {
    font: 'Times-Roman',
    fontSize: 17,
    minFontSize: 12,
    color: '#172F4A'
  });

  coverPlaceholder(440, 536, 296, 42);

  drawField(eventName, 440, 536, 296, 42, {
    font: 'Times-Bold',
    fontSize: 22,
    minFontSize: 12,
    color: '#173452'
  });
}

        // Event-specific formal certificate description.
    const certificateDescription = (() => {
      switch (category) {
        case 'technical':
        case 'hackathon':
          return 'showcasing technical knowledge, innovation and problem-solving skills';

        case 'cultural':
          return 'celebrating creativity, artistic expression and cultural enthusiasm';

        case 'workshop':
          return 'providing hands-on learning and practical skill development';

        case 'seminar':
        case 'guest lecture':
          return 'gaining valuable insights through knowledge-sharing and expert interaction';

        case 'sports':
          return 'demonstrating teamwork, discipline and sportsmanship';

        default:
          return 'participating with enthusiasm and contributing to the event';
      }
    })();

    const categoryLabel = category
      ? category.replace(/\b\w/g, char => char.toUpperCase())
      : 'Special';

    const collegeName =
      'GSSS Institute of Engineering and Technology for Women';

    const organizerText = isCollegeWide
      ? `organized by ${collegeName}`
      : `organized by the Department of ${department}, ${collegeName}`;

if (category === 'other') {

  const organizerLine = isCollegeWide
    ? 'Organized by GSSS Institute of Engineering and Technology for Women'
    : `Organized by the Department of ${department}`;

  const collegeLine =
    'GSSS Institute of Engineering and Technology for Women';

  const dateLine = eventDate
    ? eventDate
    : '';

  const descriptionLines = [
    organizerLine,
    ...(!isCollegeWide ? [collegeLine] : []),
    ...(dateLine ? [dateLine] : [])
  ];

  doc
    .font('Times-Roman')
    .fontSize(14)
    .fillColor('#222222')
    .text(descriptionLines.join('\n'), px(150), px(575), {
      width: px(876),
      height: px(100),
      align: 'center',
      lineGap: 5
    });

} else {

  // Preserve existing description for all other categories.
  const descriptionText =
    `This ${categoryLabel} event was ${organizerText}, ` +
    `${certificateDescription}` +
    (eventDate ? ` on ${eventDate}.` : '.');

  const descriptionX = px(170);
  const descriptionY = px(575);
  const descriptionWidth = px(836);
  const descriptionHeight = px(105);

  let descriptionFontSize = isCulturalOrSports ? 16 : 14;
  const minDescriptionFontSize = isCulturalOrSports ? 13 : 10;

  doc.font('Times-Roman');

  while (
    descriptionFontSize > minDescriptionFontSize &&
    doc.heightOfString(descriptionText, {
      width: descriptionWidth,
      fontSize: descriptionFontSize,
      align: 'center',
      lineGap: 2
    }) > descriptionHeight
  ) {
    descriptionFontSize -= 0.5;
  }

  doc
    .font('Times-Roman')
    .fontSize(descriptionFontSize)
    .fillColor('#222222')
    .text(descriptionText, descriptionX, descriptionY, {
      width: descriptionWidth,
      height: descriptionHeight,
      align: 'center',
      lineGap: 2
    });
}
    // HOD designation and department code.
if (!['cultural', 'sports'].includes(category) && !isCollegeWide) {
  coverPlaceholder(205, 739, 270, 32);

  if (hodPath && fs.existsSync(hodPath)) {
    doc.font('Times-Bold')
      .fontSize(10)
      .fillColor('#222222')
      .text('HEAD OF THE DEPARTMENT (HOD)', px(190), px(739), {
        width: px(270),
        align: 'center',
        lineBreak: false
      });

    doc.font('Times-Bold')
      .fontSize(10)
      .text(departmentCode, px(205), px(755), {
        width: px(270),
        align: 'center'
      });
  } else {
    drawField(department, 205, 739, 270, 32, {
      font: 'Times-Roman',
      fontSize: 9,
      minFontSize: 7,
      color: '#222222'
    });
  }
}

        // Certificate ID � positioned at the bottom-right.
coverPlaceholder(968, 795, 195, 25);

drawField(
  `CERTIFICATE ID: ${cert.certificateId || ''}`,
  968, 795, 195, 25,
  {
    font: 'Helvetica',
    fontSize: 7,
    minFontSize: 5,
    color: '#222222'
  }
);


    // Cultural and Sports: College Head signature.
if (['cultural', 'sports'].includes(category)) {
  if (fs.existsSync(collegeHeadPath)) {
    doc.image(collegeHeadPath, px(241), px(674), {
      fit: [px(230), px(42)],
      align: 'center',
      valign: 'center'
    });
  }

  // Designation below the signature boundary.
  doc.font('Times-Bold')
    .fontSize(11)
    .fillColor('#222222')
    .text('Director', px(281), px(758), {
      width: px(150),
      align: 'left'
    });

  doc.font('Times-Roman')
    .fontSize(9)
    .fillColor('#222222')
    .text('GSSSIETW, Mysuru', px(281), px(775), {
      width: px(180),
      align: 'left'
    });
} else {
  // HOD signature and designation.
  if (hodPath && fs.existsSync(hodPath)) {
    doc.image(hodPath, px(250), px(660), {
      fit: [px(190), px(48)],
      align: 'center',
      valign: 'center'
    });


  }
}


    // Principal signature for all events.
if (fs.existsSync(principalPath)) {
  doc.image(principalPath, px(720), px(674), {
    fit: [px(205), px(38)],
    align: 'center',
    valign: 'center'
  });
}

  } else {
    // TECH TEMPLATE � coordinates based on original tech.jpeg

    // Student name
    coverPlaceholder(300, 383, 576, 66);
    drawField(studentName, 300, 383, 576, 66, {
      font: 'Times-Bold',
      fontSize: 32,
      minFontSize: 18,
      color: '#172F4A'
    });

        // USN � cover the original placeholder completely.
    coverPlaceholder(430, 454, 316, 54);

    drawField(`USN: ${usn}`, 440, 464, 296, 34, {
      font: 'Times-Roman',
      fontSize: 17,
      minFontSize: 12,
      color: '#172F4A'
    });

    // Event name
    coverPlaceholder(350, 528, 476, 34);
    drawField(eventName, 350, 528, 476, 34, {
      font: 'Times-Bold',
      fontSize: 22,
      minFontSize: 12,
      color: '#172F4A'
    });

    // Event date only
coverPlaceholder(200, 565, 776, 55);
drawField(`on ${eventDate}`, 200, 565, 776, 55, {
  font: 'Times-Roman',
  fontSize: 13,
  minFontSize: 10,
  color: '#222222'
});


    // Event-specific certificate description.
    const certificateDescription = (() => {
      switch (category) {
        case 'technical':
        case 'hackathon':
          return 'showcasing technical knowledge, innovation and problem-solving skills';

        case 'cultural':
          return 'celebrating creativity, artistic expression and cultural enthusiasm';

        case 'workshop':
          return 'providing hands-on learning and practical skill development';

        case 'seminar':
        case 'guest lecture':
          return 'gaining valuable insights through knowledge-sharing and expert interaction';

        case 'sports':
          return 'demonstrating teamwork, discipline and sportsmanship';

        default:
          return 'participating with enthusiasm and contributing to the event';
      }
    })();

    const categoryLabel = category
      ? category.replace(/\b\w/g, char => char.toUpperCase())
      : 'Special';

    const collegeName =
      'GSSS Institute of Engineering and Technology for Women';

    const organizerText = isCollegeWide
      ? `organized by ${collegeName}`
      : `organized by the Department of ${department}, ${collegeName}`;

        const descriptionText =
      `This ${categoryLabel} event was ${organizerText}, ` +
      `${certificateDescription}` +
      (eventDate ? ` on ${eventDate}.` : '.');

    // Use the existing space below the event name.
    const descriptionX = px(200);
    const descriptionY = px(565);
    const descriptionWidth = px(776);
    const descriptionHeight = px(90);

    coverPlaceholder(200, 565, 776, 90);

    let descriptionFontSize = 15;

    doc.font('Times-Roman');

    while (
      descriptionFontSize > 11 &&
      doc.heightOfString(descriptionText, {
        width: descriptionWidth,
        fontSize: descriptionFontSize,
        align: 'center',
        lineGap: 4
      }) > descriptionHeight
    ) {
      descriptionFontSize -= 0.5;
    }

    doc
      .font('Times-Roman')
      .fontSize(descriptionFontSize)
      .fillColor('#222222')
      .text(descriptionText, descriptionX, descriptionY, {
        width: descriptionWidth,
        height: descriptionHeight,
        align: 'center',
        lineGap: 4
      });


    // Short department code below HOD heading.
    coverPlaceholder(205, 746, 290, 27);
    drawField(departmentCode, 205, 746, 290, 27, {
      font: 'Times-Roman',
      fontSize: 12,
      minFontSize: 10,
      color: '#222222'
    });

    // Certificate ID
    coverPlaceholder(45, 802, 300, 26);
    drawField(`Certificate ID: ${cert.certificateId || ''}`,
      45, 802, 300, 26, {
        font: 'Times-Roman',
        fontSize: 10,
        minFontSize: 8,
        color: '#222222'
      }
    );

    // HOD signature � only when an approved signature exists.
    if (hodPath && fs.existsSync(hodPath)) {
      doc.image(hodPath, px(249), px(660), {
        fit: [px(205), px(48)],
        align: 'center',
        valign: 'center'
      });
    }

    // Principal signature
    if (fs.existsSync(principalPath)) {
      doc.image(principalPath, px(726), px(660), {
        fit: [px(205), px(48)],
        align: 'center',
        valign: 'center'
      });
    }
  }


  doc.end();
};


/**
 * Generates Feedback Report PDF — official GSSSIETW letterhead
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
