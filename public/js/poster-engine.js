/**
 * poster-engine.js — Template Overlay v13 (client canvas)
 * Template: /uploads/posterclg.jpeg  895 × 1120 px
 *
 * Poster text follows the teacher-entered event data and reference sections.
 */

const POSTER_TEMPLATES = [];
function renderPosterOnCanvas(_c, _t, data) { renderDynamicPoster(_c, data); }
function getDynamicPosterSeed() { return 0; }

const TW = 895, TH = 1120;

/* ── load image ── */
function _loadImg(src) {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload  = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src.startsWith('data:') ? src : src + '?nc=' + Date.now();
  });
}

/* ── resolve data fields ── */
function _resolve(d) {
  const isTeam = d.teamEvent === true || d.teamEvent === 'true';
  const tMin = d.teamMin || d.teamMinSize || 2;
  const tMax = d.teamMax || d.teamMaxSize || 4;
  return {
    title:       (d.title        || '').trim(),
    subtitle:    (d.subtitle     || '').trim(),
    department:  (d.department   || '').trim(),
    description: (d.description  || '').trim(),
    eventDate:   (d.eventDate    || '').trim(),
    timeRange:   (d.timeRange    || '').trim(),
    venue:       (d.venue        || '').trim(),
    registrationDeadline: (d.registrationDeadline || '').trim(),
    isTeam,
    teamMin: tMin,
    teamMax: tMax,
    faculty:     (d.facultyCoordinator || d.organizer || '').trim(),
    facultyPhone:(d.facultyPhone || '').trim(),
    coordinator: (d.coordinator  || '').trim(),
    coordinatorPhone: (d.coordinatorPhone || '').trim(),
    facultyCoordinators: Array.isArray(d.facultyCoordinators) && d.facultyCoordinators.length
      ? d.facultyCoordinators
      : [{ name: d.facultyCoordinator || d.organizer || '', phone: d.facultyPhone || '' }],
    studentCoordinators: Array.isArray(d.studentCoordinators) && d.studentCoordinators.length
      ? d.studentCoordinators
      : [{ name: d.coordinator || '', phone: d.coordinatorPhone || '' }],
    eligibility: (d.eligibility  || '').trim(),
  };
}

/* ── text wrap to lines ── */
function _wrap(ctx, text, maxW, maxLines) {
  const words = (text||'').split(/\s+/).filter(Boolean);
  const lines = []; let cur = '', truncated = false;
  const pushLine = line => {
    if (lines.length < maxLines) lines.push(line);
    else truncated = true;
  };
  for (const w of words) {
    if (truncated) break;
    const test = cur ? cur+' '+w : w;
    if (ctx.measureText(test).width <= maxW) {
      cur = test;
      continue;
    }
    if (cur) {
      pushLine(cur);
      cur = '';
      if (truncated) break;
    }
    let part = '';
    for (const char of Array.from(w)) {
      if (part && ctx.measureText(part + char).width > maxW) {
        pushLine(part);
        part = '';
        if (truncated) break;
      }
      part += char;
    }
    if (!truncated) cur = part;
  }
  if (cur) {
    if (lines.length < maxLines) lines.push(cur);
    else truncated = true;
  }
  if (truncated && lines.length) {
    let last = lines[lines.length - 1];
    while (last && ctx.measureText(last + '…').width > maxW) last = Array.from(last).slice(0, -1).join('');
    lines[lines.length - 1] = last + '…';
  }
  return lines;
}

function _drawPanelHeading(ctx, text, x, y, maxW, maxFs=20, align='left') {
  let fontSize = maxFs;
  for (; fontSize >= 14; fontSize--) {
    ctx.font = `italic 700 ${fontSize}px Georgia,serif`;
    if (ctx.measureText(text).width <= maxW) break;
  }
  ctx.save();
  ctx.font = `italic 700 ${fontSize}px Georgia,serif`;
  ctx.fillStyle = '#FFD84D';
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0,0,0,0.95)';
  ctx.shadowBlur = 3;
  ctx.fillText(text, align === 'center' ? x + maxW / 2 : x, y, maxW);
  ctx.restore();
  return fontSize * 1.3;
}

function _drawPanelLines(ctx, text, x, y, maxW, maxLines, maxFs=16) {
  if (!text) return 0;
  let fontSize = maxFs, lines;
  for (; fontSize >= 11; fontSize--) {
    ctx.font = `500 ${fontSize}px Georgia,serif`;
    lines = [];
    for (const paragraph of text.split('\n')) {
      if (lines.length >= maxLines) break;
      lines.push(..._wrap(ctx, paragraph, maxW, maxLines - lines.length));
    }
    if (lines.length * fontSize * 1.2 <= 72) break;
  }
  ctx.save();
  ctx.font = `500 ${fontSize}px Georgia,serif`;
  ctx.fillStyle = '#FFFDF5';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0,0,0,0.95)';
  ctx.shadowBlur = 2;
  lines.forEach((line,i) => ctx.fillText(line, x, y + i * fontSize * 1.2, maxW));
  ctx.restore();
  return lines.length * fontSize * 1.2;
}

function _drawRegistrationPanel(ctx, d, bx, by) {
  const textX = bx + 18, textW = 338;
  _drawPanelHeading(ctx, '⚙️ Registration Details', textX, by + 10, textW, 21, 'center');
  const deadline = d.registrationDeadline || 'See event portal';
  let deadlineFs = 22, deadlineLines;
  for (; deadlineFs >= 14; deadlineFs--) {
    ctx.font = `700 ${deadlineFs}px Georgia,serif`;
    deadlineLines = _wrap(ctx, deadline, textW, 2);
    if (deadlineLines.length * deadlineFs * 1.2 <= 45) break;
  }
  const labelHeight = 18 * 1.2, gap = 5;
  const deadlineHeight = deadlineLines.length * deadlineFs * 1.2;
  const contentHeight = labelHeight + gap + deadlineHeight;
  const contentY = by + 42 + (72 - contentHeight) / 2;

  ctx.save();
  ctx.fillStyle = '#FFFDF5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0,0,0,0.95)';
  ctx.shadowBlur = 2;
  ctx.font = '500 18px Georgia,serif';
  ctx.fillText('Register before', textX + textW / 2, contentY, textW);
  ctx.font = `700 ${deadlineFs}px Georgia,serif`;
  deadlineLines.forEach((line, index) => {
    ctx.fillText(line, textX + textW / 2, contentY + labelHeight + gap + index * deadlineFs * 1.2, textW);
  });
  ctx.restore();
}

function _drawContactLine(ctx, name, phone, x, y, maxW, initialFontSize = 14) {
  const contactName = String(name || '').trim();
  const contactPhone = phone == null ? '' : String(phone).trim();
  const nameAndSeparator = contactPhone && contactName ? `${contactName}: ` : contactName;
  let fontSize = initialFontSize;
  const measureLine = () => {
    ctx.font = `500 ${fontSize}px Georgia,serif`;
    const nameWidth = ctx.measureText(nameAndSeparator).width;
    if (!contactPhone) return nameWidth;
    ctx.font = `400 ${fontSize}px Arial,sans-serif`;
    return nameWidth + ctx.measureText(contactPhone).width;
  };
  while (fontSize > 8 && measureLine() > maxW) {
    fontSize -= 0.5;
  }

  ctx.save();
  ctx.fillStyle = '#FFFDF5';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `500 ${fontSize}px Georgia,serif`;
  const nameWidth = ctx.measureText(nameAndSeparator).width;
  ctx.fillText(nameAndSeparator, x, y, maxW);
  if (contactPhone) {
    ctx.font = `400 ${fontSize}px Arial,sans-serif`;
    ctx.fillText(contactPhone, x + nameWidth, y, Math.max(0, maxW - nameWidth));
  }
  ctx.restore();
}

function _drawClippedPanel(ctx, x, y, width, height, draw) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  draw();
  ctx.restore();
}

function _drawPosterPanels(ctx, d) {
  const leftX = 58, rightX = 462;
  const topY = 550, bottomY = 710;

  _drawClippedPanel(ctx, 55, 545, 380, 136, () => {
    _drawPanelHeading(ctx, '💡 About the Event', leftX + 18, topY + 10, 338);
    _drawPanelLines(ctx, d.description, leftX + 18, topY + 42, 338, 4, 19);
  });

  _drawClippedPanel(ctx, 461, 545, 379, 136, () => {
    _drawRegistrationPanel(ctx, d, rightX, topY);
  });

  const detailRows = [
    d.eventDate ? `📅 Date: ${d.eventDate}` : '',
    d.venue ? `📍 Venue: ${d.venue}` : '',
    d.timeRange ? `⏰ Time: ${d.timeRange}` : '',
  ].filter(Boolean);
  _drawClippedPanel(ctx, 55, 704, 380, 135, () => {
    _drawPanelHeading(ctx, '👥 Event Details', leftX + 18, bottomY + 10, 338);
    _drawPanelLines(ctx, detailRows.join('\n'), leftX + 18, bottomY + 42, 338, 3, 19);
  });

  const eligibilityLines = [
    d.eligibility,
    `Registration Type: ${d.isTeam ? 'Team Event' : 'Individual Participation'}`,
    d.isTeam ? `Team Size: ${d.teamMin}–${d.teamMax} Members` : '',
  ].filter(Boolean);
  _drawClippedPanel(ctx, 461, 704, 379, 135, () => {
    _drawPanelHeading(ctx, '👥 Eligibility', rightX + 18, bottomY + 10, 338);
    _drawPanelLines(ctx, eligibilityLines.join('\n'), rightX + 18, bottomY + 42, 338, 4, 19);
  });

  const contactX = 70, contactY = 870;
  const contactWidth = 754, contactHeight = 175;
  ctx.save();
  ctx.beginPath();
  ctx.rect(contactX, contactY, contactWidth, contactHeight);
  ctx.clip();
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFD84D';
  ctx.font = 'italic 700 21px Georgia,serif';
  ctx.shadowColor = 'rgba(0,0,0,0.95)';
  ctx.shadowBlur = 3;
  ctx.fillText('📞 For Queries Contact:', contactX + 20, contactY + 10, 470);
  const facultyRows = d.facultyCoordinators.filter(item => item.name || item.phone);
  const studentRows = d.studentCoordinators.filter(item => item.name || item.phone);
  const contactFontSize = rowCount => rowCount
    ? Math.max(9, Math.min(22, Math.round(24 - 5 * Math.log2(rowCount))))
    : 15;
  const facultyFontSize = contactFontSize(facultyRows.length);
  const studentFontSize = contactFontSize(studentRows.length);
  const columnWidth = 330;
  const contactLeftX = contactX + 24;
  const contactRightX = contactX + 390;
  ctx.fillStyle = '#FFD84D';
  ctx.font = '700 15px Georgia,serif';
  ctx.fillText(`Faculty Coordinator${facultyRows.length > 1 ? 's' : ''}`, contactLeftX, contactY + 38, columnWidth);
  ctx.fillText(`Student Coordinator${studentRows.length > 1 ? 's' : ''}`, contactRightX, contactY + 38, columnWidth);
  ctx.strokeStyle = '#FFD84D';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(contactX + 370, contactY + 36);
  ctx.lineTo(contactX + 370, contactY + contactHeight - 34);
  ctx.stroke();
  facultyRows.forEach((item, index) =>
    _drawContactLine(ctx, item.name, item.phone, contactLeftX, contactY + 60 + index * facultyFontSize * 1.15, columnWidth, facultyFontSize));
  studentRows.forEach((item, index) =>
    _drawContactLine(ctx, item.name, item.phone, contactRightX, contactY + 60 + index * studentFontSize * 1.15, columnWidth, studentFontSize));
  ctx.fillStyle = '#FFFDF5';
  ctx.font = 'italic 600 16px Georgia,serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('We look forward to welcoming you!', contactX + contactWidth / 2, contactY + contactHeight - 10, contactWidth - 40);
  ctx.restore();
}

/* ══════════════════════════════════════════════
   MAIN RENDER
══════════════════════════════════════════════ */
async function renderDynamicPoster(canvas, data, _seed) {
  if (!canvas) return;
  canvas.width = TW; canvas.height = TH;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, TW, TH);
  const d = _resolve(data || {});

  /* 1. Draw template */
  const tmpl = await _loadImg('/uploads/posterclg.jpeg');
  if (tmpl) {
    ctx.drawImage(tmpl, 0, 0, TW, TH);
  } else {
    ctx.fillStyle = '#1a3a5c'; ctx.fillRect(0,0,TW,TH);
  }
  await Promise.all([
    document.fonts.load('900 64px Montserrat'),
    document.fonts.load('700 24px Poppins'),
    document.fonts.load('italic 700 20px Georgia'),
  ]);

  /* ══ BOX 1: Title + Department ══ */
  if (d.title) {
    const tlen = d.title.length;
    const maxTitleFs = tlen <= 12 ? 64 : tlen <= 24 ? 52 : tlen <= 40 ? 42 : tlen <= 60 ? 34 : 28;
    let tfs = maxTitleFs, dfs = 22, tlines = [], deptLines = [];
    for (; tfs >= 12; tfs--) {
      ctx.font = `900 ${tfs}px "Montserrat",sans-serif`;
      tlines = _wrap(ctx, d.title, 722, 6);
      if (d.department) {
        dfs = Math.max(20, Math.min(24, Math.round(tfs * 0.42)));
        ctx.font = `700 ${dfs}px "Poppins",sans-serif`;
        deptLines = _wrap(ctx, d.department, 722, 2);
      }
      const titleHeight = tlines.length * tfs * 1.02;
      const deptHeight = d.department ? 4 + deptLines.length * dfs * 1.08 : 0;
      if (titleHeight + deptHeight <= 152) break;
    }

    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';

    const tlh = tfs * 1.02;
    const tTotalH = tlines.length * tlh;
    const deptH = d.department ? 4 + deptLines.length * dfs * 1.08 : 0;
    const totalContent = tTotalH + deptH;
    const startY = 250 + (160 - totalContent) / 2;

    // Title
    const titleGradient = ctx.createLinearGradient(0, startY, 0, startY + tTotalH);
    titleGradient.addColorStop(0, '#FFF9E5');
    titleGradient.addColorStop(0.58, '#FFE28A');
    titleGradient.addColorStop(1, '#F2B92F');
    ctx.fillStyle = titleGradient;
    ctx.font = `900 ${tfs}px "Montserrat",sans-serif`;
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    tlines.forEach((l,i) => ctx.fillText(l, 58 + 778/2, startY + i*tlh, 722));
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Department
    if (d.department) {
      ctx.font = `700 ${dfs}px "Poppins",sans-serif`;
      ctx.fillStyle = '#FFFDF5';
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
      ctx.shadowBlur = 3;
      deptLines.forEach((line,i) => ctx.fillText(line, 58 + 778/2, startY + tTotalH + 4 + i * dfs * 1.08, 722));
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  if (d.subtitle) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFF4D6';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 3;
    let fontSize = 24, lines = [];
    for (; fontSize >= 10; fontSize--) {
      ctx.font = `italic 700 ${fontSize}px Georgia,serif`;
      lines = _wrap(ctx, d.subtitle.toLocaleUpperCase(), 447, 2);
      if (lines.length * fontSize * 1.12 <= 46) break;
    }
    const lineHeight = fontSize * 1.12;
    lines.forEach((line, index) => {
      ctx.fillText(line, 447.5, 486 + (index - (lines.length - 1) / 2) * lineHeight, 447);
    });
    ctx.restore();
  }

  _drawPosterPanels(ctx, d);
}

/* ── PDF ── */
function downloadPosterPDF(canvas, titleText) {
  const jsPDF = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
  if (!jsPDF) return false;
  const pdf = new jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
  const pw = pdf.internal.pageSize.getWidth();
  const ph = pdf.internal.pageSize.getHeight();
  pdf.addImage(canvas.toDataURL('image/png'),'PNG',0,0,pw,ph);
  pdf.save(((titleText||'poster').replace(/[^a-z0-9]/gi,'_').toLowerCase())+'.pdf');
  return true;
}
