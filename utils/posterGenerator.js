'use strict';
/**
 * posterGenerator.js — Template Overlay v13
 * Template: uploads/posterclg.jpeg  895 × 1120 px
 *
 * Reference layout: title, subtitle, event sections, registration QR, contacts.
 */

const puppeteer = require('puppeteer');
const path = require('path');
const fs   = require('fs');

const ROOT        = path.join(__dirname, '..');
const POSTERS_DIR = path.join(ROOT, 'uploads', 'posters');
const TEMPLATE    = path.join(ROOT, 'uploads', 'posterclg.jpeg');
if (!fs.existsSync(POSTERS_DIR)) fs.mkdirSync(POSTERS_DIR, { recursive: true });

function b64(fp, mime) {
  try { if (fs.existsSync(fp)) return `data:${mime};base64,` + fs.readFileSync(fp).toString('base64'); }
  catch(_){} return null;
}
const e = s => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

function prep(r) {
  const f = t => {
    if (!t) return '';
    const [h,m] = t.split(':').map(Number);
    return `${h%12||12}:${String(m).padStart(2,'0')} ${h>=12?'PM':'AM'}`;
  };
  const time = r.startTime && r.endTime
    ? `${f(r.startTime)} – ${f(r.endTime)}` : f(r.startTime||'');
  const date = value => value ? (() => {
    try { return new Date(value + 'T00:00:00').toLocaleDateString('en-IN',
      {weekday:'long',day:'numeric',month:'long',year:'numeric'}); }
    catch { return value; }
  })() : '';
  const isTeam = r.teamEvent === true || r.teamEvent === 'true';
  const facultyCoordinators = Array.isArray(r.facultyCoordinators) && r.facultyCoordinators.length
    ? r.facultyCoordinators
    : [{ name: r.facultyCoordinator, phone: r.organizerName }];
  const studentCoordinators = Array.isArray(r.studentCoordinators) && r.studentCoordinators.length
    ? r.studentCoordinators
    : [{ name: r.coordinatorName, phone: r.coordinatorPhone }];
  return {
    title: (r.title || '').trim(),
    subtitle: (r.subtitle || '').trim(),
    dept: (r.department || '').trim(),
    description: (r.description || '').trim().slice(0, 160),
    date: date(r.eventDate),
    time,
    venue: (r.venue?.name || r.venue || r.venueName || '').trim(),
    registrationDeadline: date(r.registrationDeadline),
    isTeam,
    teamMin: r.teamMinSize || r.teamMin || 2,
    teamMax: r.teamMaxSize || r.teamMax || 4,
    faculty: (r.facultyCoordinator || '').trim(),
    facultyPhone: (r.organizerName || '').trim(),
    coordinator: (r.coordinatorName || '').trim(),
    coordinatorPhone: (r.coordinatorPhone || '').trim(),
    facultyCoordinators,
    studentCoordinators,
    eligibility: (r.eligibilityCriteria || r.eligibility || '').trim(),
  };
}

const TEMPLATE_LIST = [
  {id:'auto',label:'College Event Poster',category:'All'},
  ...Array.from({length:10},(_,i)=>({id:`t${i+1}`,label:`Design ${i+1}`,category:'All'})),
];
function autoPickTemplate(){ return 'auto'; }

/* font size based on title length */
function titleFs(text) {
  const l = (text||'').length;
  return l<=12?64 : l<=24?52 : l<=40?42 : l<=60?34 : 28;
}

/* ── Absolute position zone ── */
function zone(x,y,w,h,inner) {
  return `<div style="position:absolute;left:${x}px;top:${y}px;
    width:${w}px;height:${h}px;overflow:hidden;">${inner}</div>`;
}

function posterPanel(heading, content) {
  return `<div style="width:100%;height:100%;padding:10px 18px;overflow:hidden;
      font-family:Georgia,serif;text-shadow:0 1px 3px rgba(0,0,0,.95);">
    <div style="color:#FFD84D;font-size:20px;font-style:italic;font-weight:700;
        line-height:1.25;margin-bottom:8px;white-space:nowrap;overflow:hidden;">
      ${heading}
    </div>
    <div class="poster-panel-content" style="color:#FFFDF5;font-size:19px;line-height:1.2;
        max-height:72px;overflow:hidden;overflow-wrap:anywhere;white-space:pre-line;">${content}</div>
  </div>`;
}

function contactLine(name, phone) {
  if (!name && !phone) return '';
  const phoneText = phone
    ? `: <span style="font-family:Arial,sans-serif;font-weight:400;font-style:normal;font-variant:normal;letter-spacing:normal;">${e(phone)}</span>`
    : '';
  return `<div class="contact-entry" style="line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;">${e(name)}${phoneText}</div>`;
}

function registrationPanel(d) {
  return `<div style="width:100%;height:100%;padding:10px 18px;overflow:hidden;
      font-family:Georgia,serif;text-shadow:0 1px 3px rgba(0,0,0,.95);">
    <div style="color:#FFD84D;font-size:20px;font-style:italic;font-weight:700;
        line-height:1.25;margin-bottom:6px;white-space:nowrap;overflow:hidden;text-align:center;">
      ⚙️ Registration Details
    </div>
    <div style="height:68px;display:flex;flex-direction:column;justify-content:center;
        align-items:center;text-align:center;color:#FFFDF5;font-size:18px;line-height:1.25;">
      <div>Register before</div>
      <div class="poster-registration-deadline" style="font-size:22px;font-weight:700;
          max-height:54px;margin-top:4px;overflow:hidden;overflow-wrap:anywhere;">
        ${e(d.registrationDeadline || 'See event portal')}
      </div>
    </div>
  </div>`;
}

function buildHTML(d, tB64) {
  const tfs = titleFs(d.title);
  const dfs = Math.max(20, Math.min(24, Math.round(tfs * 0.42)));
  const subtitle = e(d.subtitle);
  const eventDetails = [
    d.date && `📅 Date: ${d.date}`,
    d.venue && `📍 Venue: ${d.venue}`,
    d.time && `⏰ Time: ${d.time}`,
  ].filter(Boolean).map(e).join('\n');
  const eligibility = [
    d.eligibility,
    `Registration Type: ${d.isTeam ? 'Team Event' : 'Individual Participation'}`,
    d.isTeam && `Team Size: ${d.teamMin}–${d.teamMax} Members`,
  ].filter(Boolean).map(e).join('\n');
  const facultyContacts = d.facultyCoordinators.map(item => contactLine(item.name, item.phone)).filter(Boolean);
  const studentContacts = d.studentCoordinators.map(item => contactLine(item.name, item.phone)).filter(Boolean);
  const contactFontSize = count => count
    ? Math.max(9, Math.min(22, Math.round(24 - 5 * Math.log2(count))))
    : 15;
  const facultyContactFontSize = contactFontSize(facultyContacts.length);
  const studentContactFontSize = contactFontSize(studentContacts.length);

  return `<!DOCTYPE html><html><head><meta charset="UTF-8">
<style>
@import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700;800;900&family=Poppins:wght@400;500;600;700;800&display=swap');
*,*::before,*::after{margin:0;padding:0;box-sizing:border-box;}
html,body{width:895px;height:1120px;overflow:hidden;background:transparent;}
</style></head><body>
<div style="position:relative;width:895px;height:1120px;">

  <!-- Template background image -->
  <img src="${tB64}"
       style="position:absolute;inset:0;width:895px;height:1120px;object-fit:cover;"
       alt=""/>

  <!-- ═══ BOX 1: Event Title + Department  x=48 y=228 w=808 h=200 ═══ -->
  ${zone(48,228,808,200,`
    <div style="
      width:100%;height:100%;
      display:flex;flex-direction:column;
      align-items:center;justify-content:center;
      padding:10px 32px;gap:8px;overflow:hidden;">

      <!-- Title -->
      <div id="posterTitle" style="
        font-family:'Montserrat',sans-serif;
        font-size:${tfs}px;font-weight:900;
        background:linear-gradient(180deg,#FFFBEA 0%,#FFE28A 58%,#F2B92F 100%);
        -webkit-background-clip:text;background-clip:text;
        -webkit-text-fill-color:transparent;
        text-align:center;line-height:1.08;
        flex:0 0 auto;max-width:100%;
        word-break:break-word;overflow-wrap:anywhere;
        filter:drop-shadow(0 2px 3px rgba(0,0,0,0.95));
        width:100%;">
        ${e(d.title)}
      </div>

      <!-- Department -->
      ${d.dept ? `<div id="posterDepartment" style="
        font-family:'Poppins',sans-serif;
        font-size:${dfs}px;font-weight:700;
        color:#FFFDF5;
        text-align:center;line-height:1.15;
        flex:0 0 auto;max-width:100%;
        word-break:break-word;overflow-wrap:anywhere;
        text-shadow:0 1px 3px rgba(0,0,0,0.95);
        width:100%;">
        ${e(d.dept)}
      </div>` : ''}
    </div>
  `)}

  <!-- ═══ BOX 2: Poster Subtitle  x=198 y=450 w=516 h=65 ═══ -->
  ${zone(198,450,516,65,d.subtitle ? `
    <div style="width:100%;height:100%;display:flex;align-items:center;
        justify-content:center;padding:4px 16px;overflow:hidden;">
      <div id="posterSubtitle" style="font-family:Georgia,serif;font-size:20px;
          font-style:italic;font-weight:700;color:#FFF4D6;text-align:center;
          line-height:1.1;text-transform:uppercase;overflow:hidden;
          overflow-wrap:anywhere;text-shadow:0 1px 3px rgba(0,0,0,.95);width:100%;">
        ${subtitle}
      </div>
    </div>` : '')}

  <!-- ═══ BOX 3: About the Event ═══ -->
  ${zone(48,550,390,125,posterPanel('💡 About the Event', e(d.description)))}

  <!-- ═══ BOX 4: Registration Details ═══ -->
  ${zone(452,550,404,125,registrationPanel(d))}

  <!-- ═══ BOX 5: Event Details ═══ -->
  ${zone(48,710,390,125,posterPanel('📋 Event Details', eventDetails))}

  <!-- ═══ BOX 6: Eligibility ═══ -->
  ${zone(452,710,404,125,posterPanel('✅ Eligibility', eligibility))}

  <!-- ═══ BOX 7: Coordinators ═══ -->
  ${zone(48,870,808,185,`
    <div id="contactBox" style="width:100%;height:175px;padding:8px 20px;display:flex;flex-direction:column;
        box-sizing:border-box;overflow:hidden;font-family:Georgia,serif;
        text-shadow:0 1px 3px rgba(0,0,0,.95);">
      <div id="contactHeader" style="color:#FFD84D;font-size:21px;font-style:italic;font-weight:700;
          line-height:1.1;margin-bottom:4px;flex:0 0 auto;white-space:nowrap;">📞 For Queries Contact:</div>
      <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;
          flex:1;min-height:0;overflow:hidden;">
        <div class="contact-column" data-contact-count="${facultyContacts.length}" style="min-width:0;min-height:0;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-start;">
          <div class="contact-label" style="color:#FFD84D;font-weight:700;font-size:15px;
              white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.2;">Faculty Coordinator${facultyContacts.length > 1 ? 's' : ''}</div>
          <div class="contact-entries" style="color:#FFFDF5;font-size:${facultyContactFontSize}px;line-height:1.15;display:flex;flex-direction:column;gap:2px;min-height:0;overflow:hidden;">${facultyContacts.join('')}</div>
        </div>
        <div class="contact-column" data-contact-count="${studentContacts.length}" style="min-width:0;min-height:0;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-start;
            border-left:2px solid #FFD84D;padding-left:10px;">
          <div class="contact-label" style="color:#FFD84D;font-weight:700;font-size:15px;
              white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.2;">Student Coordinator${studentContacts.length > 1 ? 's' : ''}</div>
          <div class="contact-entries" style="color:#FFFDF5;font-size:${studentContactFontSize}px;line-height:1.15;display:flex;flex-direction:column;gap:2px;min-height:0;overflow:hidden;">${studentContacts.join('')}</div>
        </div>
      </div>
      <div id="contactWelcome" style="flex:0 0 auto;margin-top:4px;color:#FFFDF5;font-size:16px;font-style:italic;
          font-weight:600;line-height:1.1;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
        We look forward to welcoming you!
      </div>
    </div>
  `)}

</div></body></html>`;
}

async function generateEventPoster(eventData, _tid) {
  const d    = prep(eventData);
  const tB64 = b64(TEMPLATE,'image/jpeg');
  if (!tB64) throw new Error('Template not found: uploads/posterclg.jpeg');
  const html  = buildHTML(d, tB64);
  const fname = `poster_${String(eventData._id || Date.now())}_${Date.now()}.png`;
  const fpath = path.join(POSTERS_DIR, fname);
  let browser;
  try {
    browser = await puppeteer.launch({ headless:true,
      args:['--no-sandbox','--disable-setuid-sandbox',
            '--disable-dev-shm-usage','--disable-gpu'] });
    const page = await browser.newPage();
    await page.setViewport({width:895,height:1120,deviceScaleFactor:2});
    await page.setContent(html,{waitUntil:'domcontentloaded',timeout:30000});
    await page.evaluateHandle('document.fonts.ready');
    await page.evaluate(() => {
      const title = document.getElementById('posterTitle');
      const department = document.getElementById('posterDepartment');
      if (title) {
        const container = title.parentElement;
        const availableHeight = container.clientHeight - 16;
        let titleSize = parseFloat(getComputedStyle(title).fontSize);
        while (titleSize >= 12) {
          title.style.fontSize = `${titleSize}px`;
          if (department) {
            department.style.fontSize = `${Math.max(20, Math.min(24, Math.round(titleSize * 0.42)))}px`;
          }
          const totalHeight = title.getBoundingClientRect().height
            + (department ? 6 + department.getBoundingClientRect().height : 0);
          if (totalHeight <= availableHeight) break;
          titleSize -= 1;
        }
      }

      const subtitle = document.getElementById('posterSubtitle');
      if (subtitle) {
        const container = subtitle.parentElement;
        const availableHeight = container.clientHeight - 8;
        for (let fontSize = 20; fontSize >= 9; fontSize--) {
          subtitle.style.fontSize = `${fontSize}px`;
          if (subtitle.getBoundingClientRect().height <= availableHeight) break;
        }
      }

      document.querySelectorAll('.poster-panel-content').forEach(content => {
        for (let fontSize = 19; fontSize >= 10; fontSize--) {
          content.style.fontSize = `${fontSize}px`;
          if (content.scrollHeight <= content.clientHeight) break;
        }
      });

      document.querySelectorAll('.poster-registration-deadline').forEach(deadline => {
        for (let fontSize = 22; fontSize >= 14; fontSize--) {
          deadline.style.fontSize = `${fontSize}px`;
          if (deadline.scrollHeight <= deadline.clientHeight) break;
        }
      });

      // Contact box: shrink all label + entry font sizes until everything fits inside the box
      const contactBox = document.getElementById('contactBox');
      if (contactBox) {
        contactBox.querySelectorAll('.contact-column').forEach(column => {
          const entries = column.querySelector('.contact-entries');
          const count = Number(column.dataset.contactCount) || 0;
          let fontSize = count
            ? Math.max(9, Math.min(22, Math.round(24 - 5 * Math.log2(count))))
            : 15;
          while (fontSize > 8) {
            entries.style.fontSize = `${fontSize}px`;
            const rowsFitWidth = Array.from(entries.children).every(row => row.scrollWidth <= row.clientWidth + 1);
            const rowsFitHeight = entries.scrollHeight <= entries.clientHeight + 1;
            if (rowsFitWidth && rowsFitHeight) break;
            fontSize--;
          }
        });
      }
    });
    await new Promise(r=>setTimeout(r,300));
    const buf = await page.screenshot({clip:{x:0,y:0,width:895,height:1120},type:'png'});
    fs.writeFileSync(fpath,buf);
    return fpath;
  } finally { if(browser) await browser.close().catch(()=>{}); }
}

async function deleteGeneratedPoster(posterUrl) {
  const prefix = '/uploads/posters/';
  if (typeof posterUrl !== 'string' || !posterUrl.startsWith(prefix)) return;

  const filename = posterUrl.slice(prefix.length);
  if (!filename || filename !== path.basename(filename) ||
      !filename.startsWith('poster_') || path.extname(filename).toLowerCase() !== '.png') return;

  const posterPath = path.join(POSTERS_DIR, filename);
  try {
    await fs.promises.unlink(posterPath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

module.exports = { generateEventPoster, deleteGeneratedPoster, TEMPLATE_LIST, autoPickTemplate };
