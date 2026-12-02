/* ============================================================
   FSM Book Club · 인스타그램 스토리 카드 (1080 × 1920)
   Canvas 2D로 세 가지 스타일을 그립니다.
     dark  · 다크 매거진
     cream · 크림 폴라로이드
     gold  · FSM 골드
   ============================================================ */
(function (global) {
  'use strict';

  var W = 1080, H = 1920;

  var SANS = '"Apple SD Gothic Neo","Pretendard","Malgun Gothic","Noto Sans KR","Segoe UI",sans-serif';
  var SERIF = '"Nanum Myeongjo","AppleMyungjo","Batang","Noto Serif KR","Georgia",serif';

  var C = {
    wheat: '#f6e7c4',
    sauce: '#a8321f',
    deep: '#2b1a12',
    noodle: '#e8c86a',
    paper: '#fffaf0',
    ink: '#1a110b',
    cream: '#f6e7c4',
    muted: '#6b5445'
  };

  var CLUB_FULL = '날아다니는 스파게티 괴물교 독서회';
  var CLUB_EN = 'FSM BOOK CLUB';
  var HANDLE = '@fsmbookclub';

  var canvas = null, ctx = null;

  function setCanvas(c) {
    canvas = c;
    ctx = c.getContext('2d');
  }

  /* ---------- helpers ---------- */
  function font(weight, size, family) {
    return weight + ' ' + size + 'px ' + (family || SANS);
  }

  function rr(x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function setFont(f) {
    ctx.font = f;
  }

  function wrapLines(text, maxWidth, f) {
    setFont(f);
    var paragraphs = String(text == null ? '' : text).split(/\n+/);
    var lines = [];
    for (var p = 0; p < paragraphs.length; p++) {
      var para = paragraphs[p].trim();
      if (!para) continue;
      var words = para.split(' ');
      var line = '';
      for (var i = 0; i < words.length; i++) {
        var word = words[i];
        var candidate = line ? line + ' ' + word : word;
        if (ctx.measureText(candidate).width <= maxWidth) {
          line = candidate;
          continue;
        }
        if (line) { lines.push(line); line = ''; }
        // 단어 하나가 한 줄보다 길면 글자 단위로 쪼갭니다
        if (ctx.measureText(word).width > maxWidth) {
          var chunk = '';
          for (var c = 0; c < word.length; c++) {
            if (chunk && ctx.measureText(chunk + word[c]).width > maxWidth) {
              lines.push(chunk);
              chunk = word[c];
            } else {
              chunk += word[c];
            }
          }
          line = chunk;
        } else {
          line = word;
        }
      }
      if (line) lines.push(line);
    }
    return lines;
  }

  function ellipsize(line, maxWidth, f) {
    setFont(f);
    if (ctx.measureText(line).width <= maxWidth) return line;
    var out = line;
    while (out.length > 1 && ctx.measureText(out + '…').width > maxWidth) {
      out = out.slice(0, -1);
    }
    return out + '…';
  }

  /**
   * opts: { x, y, maxWidth, font, lineHeight, color, maxLines, align, glow }
   * y = 첫 줄의 baseline
   */
  function paragraph(text, opts) {
    var f = opts.font;
    var lines = wrapLines(text, opts.maxWidth, f);
    if (opts.maxLines && lines.length > opts.maxLines) {
      lines = lines.slice(0, opts.maxLines);
      lines[lines.length - 1] = ellipsize(lines[lines.length - 1], opts.maxWidth, f);
    }
    setFont(f);
    ctx.fillStyle = opts.color || C.deep;
    ctx.textAlign = opts.align || 'left';
    ctx.textBaseline = 'alphabetic';
    if (opts.glow) {
      ctx.shadowColor = opts.glow;
      ctx.shadowBlur = 26;
    }
    for (var i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], opts.x, opts.y + i * opts.lineHeight);
    }
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    return lines.length * opts.lineHeight;
  }

  function spacedText(text, x, y, spacing, f, color, align) {
    setFont(f);
    ctx.fillStyle = color;
    ctx.textBaseline = 'alphabetic';
    var chars = String(text).split('');
    var widths = chars.map(function (c) { return ctx.measureText(c).width; });
    var total = widths.reduce(function (a, b) { return a + b; }, 0) + spacing * Math.max(0, chars.length - 1);
    var start = align === 'center' ? x - total / 2 : (align === 'right' ? x - total : x);
    ctx.textAlign = 'left';
    var cx = start;
    for (var i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], cx, y);
      cx += widths[i] + spacing;
    }
    return total;
  }

  function drawStars(cx, y, rating, size, align) {
    var full = Math.max(0, Math.min(5, Math.round(rating || 0)));
    setFont(font(600, size, SANS));
    ctx.textBaseline = 'alphabetic';
    var gap = size * 0.16;
    var starW = ctx.measureText('★').width + gap;
    var total = starW * 5 - gap;
    var startX;
    if (align === 'center') startX = cx - total / 2;
    else if (align === 'right') startX = cx - total;
    else startX = cx;
    ctx.textAlign = 'left';
    for (var i = 0; i < 5; i++) {
      ctx.fillStyle = i < full ? C.noodle : 'rgba(255,255,255,0.18)';
      if (align === 'center' && i >= full) ctx.fillStyle = 'rgba(232,200,106,0.22)';
      ctx.fillText('★', startX + i * starW, y);
    }
    return total;
  }

  function drawStarsOnLight(cx, y, rating, size, align) {
    var full = Math.max(0, Math.min(5, Math.round(rating || 0)));
    setFont(font(600, size, SANS));
    ctx.textBaseline = 'alphabetic';
    var gap = size * 0.16;
    var starW = ctx.measureText('★').width + gap;
    var total = starW * 5 - gap;
    var startX = align === 'center' ? cx - total / 2 : (align === 'right' ? cx - total : cx);
    ctx.textAlign = 'left';
    for (var i = 0; i < 5; i++) {
      ctx.fillStyle = i < full ? C.sauce : '#ddcbaa';
      ctx.fillText('★', startX + i * starW, y);
    }
    return total;
  }

  function drawCover(img, x, y, w, h) {
    var iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight;
    if (!iw || !ih) return;
    var scale = Math.max(w / iw, h / ih);
    var dw = iw * scale, dh = ih * scale;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  function blurBackdrop(img, alpha, blurPx) {
    if (!img) return;
    ctx.save();
    ctx.globalAlpha = alpha == null ? 0.55 : alpha;
    try { ctx.filter = 'blur(' + (blurPx || 28) + 'px)'; } catch (e) { /* older browsers */ }
    var over = 1.12;
    var iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight;
    var scale = Math.max((W * over) / iw, (H * over) / ih);
    var dw = iw * scale, dh = ih * scale;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.restore();
  }

  function noodleCurves(color, alpha, seed) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    var xs = [[-120, 320, 700, 1200], [1180, 700, 420, -80], [-200, 120, 900, 1200]];
    for (var i = 0; i < xs.length; i++) {
      var p = xs[i];
      ctx.globalAlpha = alpha * (0.65 + 0.35 * (i % 2)) * (seed || 1);
      ctx.lineWidth = 26 + i * 14;
      ctx.beginPath();
      ctx.moveTo(p[0], 220 + i * 520);
      ctx.bezierCurveTo(p[1], 120 + i * 560, p[2], 780 + i * 260, p[3], 480 + i * 540);
      ctx.stroke();
    }
    ctx.restore();
  }

  function dateText(iso) {
    var d = iso ? new Date(iso) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    var y = d.getFullYear();
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var day = ('0' + d.getDate()).slice(-2);
    return y + '.' + m + '.' + day;
  }

  function paperTexture() {
    ctx.save();
    var seed = 12345;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (var i = 0; i < 520; i++) {
      var x = rnd() * W, y = rnd() * H, r = 1 + rnd() * 2.2;
      ctx.fillStyle = 'rgba(43,26,18,' + (0.018 + rnd() * 0.03).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---------- 스타일 1 · 다크 매거진 ---------- */
  function renderDark(d) {
    ctx.fillStyle = '#0d0a08';
    ctx.fillRect(0, 0, W, H);

    var photoH = 1080;
    if (d.photo) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, photoH);
      ctx.clip();
      drawCover(d.photo, 0, 0, W, photoH);
      ctx.restore();
      // 사진 아래를 배경색으로 자연스럽게 녹임
      var g = ctx.createLinearGradient(0, photoH - 420, 0, photoH + 40);
      g.addColorStop(0, 'rgba(13,10,8,0)');
      g.addColorStop(0.62, 'rgba(13,10,8,0.82)');
      g.addColorStop(1, '#0d0a08');
      ctx.fillStyle = g;
      ctx.fillRect(0, photoH - 420, W, 460);
      // 상단 가독성
      var top = ctx.createLinearGradient(0, 0, 0, 260);
      top.addColorStop(0, 'rgba(13,10,8,0.55)');
      top.addColorStop(1, 'rgba(13,10,8,0)');
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, W, 260);
    } else {
      var bg = ctx.createRadialGradient(W / 2, 540, 60, W / 2, 540, 780);
      bg.addColorStop(0, '#3a2413');
      bg.addColorStop(1, '#0d0a08');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, photoH);
      noodleCurves('#e8c86a', 0.16, 1);
      ctx.save();
      ctx.strokeStyle = 'rgba(232,200,106,0.34)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(W / 2, 540, 268, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([10, 14]);
      ctx.strokeStyle = 'rgba(232,200,106,0.22)';
      ctx.beginPath();
      ctx.arc(W / 2, 540, 292, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.95;
      setFont('400px "Apple Color Emoji","Segoe UI Emoji",sans-serif');
      ctx.textAlign = 'center';
      ctx.fillText('🍝', W / 2, 690);
      ctx.restore();
    }

    // 상단 kicker
    spacedText(CLUB_EN, 72, 96, 8, font(800, 25, SANS), 'rgba(232,200,106,0.95)');
    spacedText('BOOK REVIEW', 1008, 96, 6, font(700, 22, SANS), 'rgba(246,231,196,0.62)', 'right');
    ctx.strokeStyle = 'rgba(232,200,106,0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(72, 132);
    ctx.lineTo(1008, 132);
    ctx.stroke();

    var titleFont = font(800, 68, SERIF);
    var titleLines = wrapLines(d.title, 936, titleFont);
    if (titleLines.length > 2) {
      titleLines = titleLines.slice(0, 2);
      titleLines[1] = ellipsize(titleLines[1], 936, titleFont);
    }
    var titleY = 1180;
    paragraph(titleLines.join('\n'), {
      x: 72, y: titleY, maxWidth: 936, font: titleFont, lineHeight: 84,
      color: '#fffaf0', maxLines: 2, glow: 'rgba(0,0,0,0.45)'
    });

    var afterTitle = titleY + (titleLines.length - 1) * 84;
    var authorY = afterTitle + 58;
    if (d.author) {
      setFont(font(500, 32, SANS));
      ctx.fillStyle = '#c9b48a';
      ctx.textAlign = 'left';
      ctx.fillText(ellipsize(d.author, 900, ctx.font), 72, authorY);
    }

    drawStars(74, authorY + 62, d.rating, 42, 'left');

    // 한줄평
    var ruleY = authorY + 108;
    ctx.strokeStyle = 'rgba(232,200,106,0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(72, ruleY);
    ctx.lineTo(1008, ruleY);
    ctx.stroke();

    spacedText('한줄평', 72, ruleY + 46, 6, font(700, 22, SANS), 'rgba(232,200,106,0.9)');

    var oneFont = font(700, 76, SERIF);
    var oneText = d.oneliner ? '“' + d.oneliner + '”' : '';
    paragraph(oneText, {
      x: 72, y: 1580, maxWidth: 930, font: oneFont, lineHeight: 96,
      color: '#fffaf0', maxLines: 3, glow: 'rgba(0,0,0,0.35)'
    });

    // 하단
    ctx.strokeStyle = 'rgba(232,200,106,0.2)';
    ctx.beginPath();
    ctx.moveTo(72, 1806);
    ctx.lineTo(1008, 1806);
    ctx.stroke();

    var name = d.author_name || '';
    setFont(font(700, 30, SANS));
    ctx.fillStyle = C.wheat;
    ctx.textAlign = 'left';
    ctx.fillText(name, 72, 1862);
    var nameW = ctx.measureText(name).width;
    setFont(font(500, 28, SANS));
    ctx.fillStyle = 'rgba(201,180,138,0.9)';
    ctx.fillText(' · ' + dateText(d.date), 72 + nameW, 1862);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(160,139,109,0.9)';
    ctx.fillText(HANDLE, 1008, 1862);
    ctx.textAlign = 'left';
  }

  /* ---------- 스타일 2 · 크림 폴라로이드 ---------- */
  function renderCream(d) {
    ctx.fillStyle = C.cream;
    ctx.fillRect(0, 0, W, H);
    var wash = ctx.createLinearGradient(0, 0, W, H);
    wash.addColorStop(0, 'rgba(255,250,240,0.55)');
    wash.addColorStop(0.5, 'rgba(255,250,240,0)');
    wash.addColorStop(1, 'rgba(168,50,31,0.06)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, W, H);
    paperTexture();

    spacedText(CLUB_EN, W / 2, 130, 10, font(800, 27, SANS), C.sauce, 'center');

    // 폴라로이드
    var cardW = 840, cardH = 1010;
    var cx = W / 2, cy = 232 + cardH / 2;
    var angle = -2.4 * Math.PI / 180;

    ctx.save();
    ctx.shadowColor = 'rgba(43,26,18,0.22)';
    ctx.shadowBlur = 44;
    ctx.shadowOffsetY = 20;
    ctx.fillStyle = '#fffdf8';
    rr(cx - cardW / 2, cy - cardH / 2, cardW, cardH, 6);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    var lx = -cardW / 2, ly = -cardH / 2;

    // 사진 영역
    var pad = 36;
    var px = lx + pad, py = ly + pad, pw = cardW - pad * 2, ph = 700;
    ctx.save();
    rr(px, py, pw, ph, 2);
    ctx.clip();
    if (d.photo) {
      drawCover(d.photo, px, py, pw, ph);
    } else {
      var ph2 = ctx.createLinearGradient(px, py, px + pw, py + ph);
      ph2.addColorStop(0, '#e7d3a8');
      ph2.addColorStop(1, '#c9a671');
      ctx.fillStyle = ph2;
      ctx.fillRect(px, py, pw, ph);
      setFont('170px "Apple Color Emoji","Segoe UI Emoji",sans-serif');
      ctx.textAlign = 'center';
      ctx.globalAlpha = 0.85;
      ctx.fillText('🍝', px + pw / 2, py + ph / 2 + 60);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(43,26,18,0.12)';
    ctx.lineWidth = 1.5;
    rr(px, py, pw, ph, 2);
    ctx.stroke();

    // 캡션
    var capY = py + ph + 62;
    var tFont = font(800, 42, SANS);
    var tLines = wrapLines(d.title, pw - 20, tFont);
    if (tLines.length > 2) { tLines = tLines.slice(0, 2); tLines[1] = ellipsize(tLines[1], pw - 20, tFont); }
    paragraph(tLines.join('\n'), {
      x: lx + cardW / 2, y: capY, maxWidth: pw - 20, font: tFont, lineHeight: 52,
      color: C.deep, maxLines: 2, align: 'center'
    });
    var capAfter = capY + (tLines.length - 1) * 52;

    if (d.author) {
      setFont(font(500, 28, SANS));
      ctx.fillStyle = C.muted;
      ctx.textAlign = 'center';
      ctx.fillText(ellipsize(d.author, pw - 40, ctx.font), lx + cardW / 2, capAfter + 54);
    }
    drawStarsOnLight(lx + cardW / 2, capAfter + 118, d.rating, 34, 'center');
    ctx.restore();

    // 테이프
    function tape(x, y, rot) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = 'rgba(255,253,245,0.66)';
      ctx.fillRect(-82, -22, 164, 44);
      ctx.strokeStyle = 'rgba(43,26,18,0.07)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-82, -22, 164, 44);
      ctx.restore();
    }
    tape(cx - cardW / 2 + 96, cy - cardH / 2 + 4, -32 * Math.PI / 180);
    tape(cx + cardW / 2 - 96, cy - cardH / 2 + 2, 30 * Math.PI / 180);

    // 한줄평
    var oneFont = font(700, 72, SERIF);
    var oneText = d.oneliner ? '“' + d.oneliner + '”' : '';
    paragraph(oneText, {
      x: W / 2, y: 1350, maxWidth: 860, font: oneFont, lineHeight: 94,
      color: C.deep, maxLines: 3, align: 'center'
    });

    // 작성자 · 날짜
    ctx.strokeStyle = 'rgba(168,50,31,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 54, 1572);
    ctx.lineTo(W / 2 + 54, 1572);
    ctx.stroke();

    setFont(font(800, 34, SANS));
    ctx.fillStyle = C.sauce;
    ctx.textAlign = 'center';
    ctx.fillText(d.author_name || '', W / 2, 1640);

    setFont(font(500, 28, SANS));
    ctx.fillStyle = C.muted;
    ctx.fillText(dateText(d.date), W / 2, 1684);

    // 푸터
    setFont(font(600, 27, SANS));
    ctx.fillStyle = 'rgba(107,84,69,0.9)';
    ctx.fillText(CLUB_FULL, W / 2, 1802);

    setFont(font(400, 26, SERIF));
    ctx.fillStyle = C.sauce;
    ctx.fillText('In Pasta We Trust.', W / 2, 1846);

    ctx.textAlign = 'left';
  }

  /* ---------- 스타일 3 · FSM 골드 ---------- */
  function renderGold(d) {
    var bg = ctx.createRadialGradient(W / 2, 700, 40, W / 2, 900, 1250);
    bg.addColorStop(0, '#43290f');
    bg.addColorStop(0.55, '#1d1209');
    bg.addColorStop(1, '#0e0906');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    noodleCurves('#e8c86a', 0.16, 1.2);
    noodleCurves('#f6e7c4', 0.07, 0.8);

    spacedText('THE CHURCH OF THE FLYING SPAGHETTI MONSTER', W / 2, 108, 4.4, font(700, 19, SANS), 'rgba(232,200,106,0.72)', 'center');
    spacedText(CLUB_EN, W / 2, 158, 12, font(800, 30, SANS), '#f0d79a', 'center');

    // 원형 사진
    var cx = W / 2, cy = 700, r = 300;
    ctx.save();
    ctx.shadowColor = 'rgba(232,200,106,0.35)';
    ctx.shadowBlur = 50;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    if (d.photo) {
      drawCover(d.photo, cx - r, cy - r, r * 2, r * 2);
    } else {
      var gph = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      gph.addColorStop(0, '#6b4318');
      gph.addColorStop(1, '#2a1a0c');
      ctx.fillStyle = gph;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      setFont('260px "Apple Color Emoji","Segoe UI Emoji",sans-serif');
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText('🍝', cx, cy + 90);
    }
    ctx.restore();

    ctx.strokeStyle = '#e8c86a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232,200,106,0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 26, 0, Math.PI * 2);
    ctx.stroke();

    // 별
    drawStars(cx, 1112, d.rating, 40, 'center');

    // 제목
    var tFont = font(800, 66, SERIF);
    paragraph(d.title, {
      x: cx, y: 1200, maxWidth: 880, font: tFont, lineHeight: 82,
      color: '#fff6e2', maxLines: 2, align: 'center'
    });

    setFont(font(500, 32, SANS));
    ctx.fillStyle = '#d9b982';
    ctx.textAlign = 'center';
    if (d.author) ctx.fillText(ellipsize(d.author, 800, ctx.font), cx, 1300);

    // 한줄평
    var oneFont = font(700, 74, SERIF);
    var oneText = d.oneliner ? '“' + d.oneliner + '”' : '';
    paragraph(oneText, {
      x: cx, y: 1490, maxWidth: 880, font: oneFont, lineHeight: 96,
      color: '#fffaf0', maxLines: 3, align: 'center', glow: 'rgba(232,200,106,0.25)'
    });

    // 하단
    var lg = ctx.createLinearGradient(cx - 150, 0, cx + 150, 0);
    lg.addColorStop(0, 'rgba(232,200,106,0)');
    lg.addColorStop(0.5, 'rgba(232,200,106,0.85)');
    lg.addColorStop(1, 'rgba(232,200,106,0)');
    ctx.strokeStyle = lg;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 150, 1770);
    ctx.lineTo(cx + 150, 1770);
    ctx.stroke();

    setFont(font(700, 30, SANS));
    ctx.fillStyle = '#f6e7c4';
    ctx.fillText(d.author_name || '', cx, 1828);

    setFont(font(500, 26, SANS));
    ctx.fillStyle = 'rgba(200,167,111,0.85)';
    ctx.fillText(dateText(d.date), cx, 1868);

    ctx.textAlign = 'left';
  }

  function render(data) {
    if (!ctx) throw new Error('canvas가 준비되지 않았습니다.');
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    var style = data.style || 'dark';
    if (style === 'cream') renderCream(data);
    else if (style === 'gold') renderGold(data);
    else renderDark(data);
    ctx.restore();
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      if (!src) { reject(new Error('이미지 없음')); return; }
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('이미지를 불러오지 못했습니다.')); };
      img.src = src;
    });
  }

  function toBlob() {
    return new Promise(function (resolve, reject) {
      if (!canvas) { reject(new Error('canvas가 준비되지 않았습니다.')); return; }
      try {
        canvas.toBlob(function (blob) {
          if (blob) resolve(blob);
          else reject(new Error('이미지를 만들지 못했습니다. (사진 출처 확인 필요)'));
        }, 'image/png');
      } catch (e) {
        reject(e);
      }
    });
  }

  global.FSMStory = {
    W: W, H: H,
    styles: [
      { id: 'dark', label: '다크 매거진' },
      { id: 'cream', label: '크림 폴라로이드' },
      { id: 'gold', label: 'FSM 골드' }
    ],
    setCanvas: setCanvas,
    render: render,
    loadImage: loadImage,
    toBlob: toBlob
  };
})(window);
