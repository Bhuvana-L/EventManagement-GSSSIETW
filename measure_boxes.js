/**
 * measure_boxes.js
 * Opens the poster template in Puppeteer at exact canvas size,
 * then overlays a measurement grid and prints pixel coords of each dark box.
 * Run: node measure_boxes.js
 */
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const TEMPLATE = path.join(__dirname, 'uploads', 'posterclg.jpeg');

(async () => {
  const imgB64 = fs.readFileSync(TEMPLATE).toString('base64');
  const src = `data:image/jpeg;base64,${imgB64}`;

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
<style>
*{margin:0;padding:0;box-sizing:border-box;}
html,body{width:895px;height:1120px;overflow:hidden;}
#wrap{position:relative;width:895px;height:1120px;}
#wrap img{position:absolute;inset:0;width:895px;height:1120px;}
/* red measurement dots every 10px */
#grid{position:absolute;inset:0;pointer-events:none;}
</style></head><body>
<div id="wrap">
  <img src="${src}" />
  <canvas id="grid" width="895" height="1120"></canvas>
</div>
<script>
  // Draw a ruler grid
  const c = document.getElementById('grid');
  const ctx = c.getContext('2d');
  ctx.strokeStyle = 'rgba(255,0,0,0.25)';
  ctx.lineWidth = 0.5;
  for(let y=0;y<=1120;y+=50){
    ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(895,y);ctx.stroke();
    ctx.fillStyle='red';ctx.font='10px monospace';ctx.fillText(y,2,y-1);
  }
  for(let x=0;x<=895;x+=50){
    ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,1120);ctx.stroke();
    ctx.fillStyle='red';ctx.font='10px monospace';ctx.fillText(x,x+1,10);
  }
<\/script>
</body></html>`;

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 895, height: 1120, deviceScaleFactor: 2 });
  await page.setContent(html, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 500));
  const buf = await page.screenshot({ clip: { x: 0, y: 0, width: 895, height: 1120 }, type: 'png' });
  const out = path.join(__dirname, 'uploads', 'template_grid.png');
  fs.writeFileSync(out, buf);
  console.log('Saved to:', out);
  await browser.close();
})();
