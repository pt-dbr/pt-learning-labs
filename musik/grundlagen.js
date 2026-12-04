'use strict';

(() => {
  const notes = [
    ['c′','cis′','ces′',60], ['d′','dis′','des′',62], ['e′','eis′','es′',64],
    ['f′','fis′','fes′',65], ['g′','gis′','ges′',67], ['a′','ais′','as′',69],
    ['h′','his′','b′',71], ['c′′','cis′′','ces′′',72],
    ['d′′','dis′′','des′′',74], ['e′′','eis′′','es′′',76],
    ['f′′','fis′′','fes′′',77], ['g′′','gis′′','ges′′',79],
  ];
  const values = [
    ['Ganze Note',4,'4'], ['Halbe Note',2,'2'], ['Viertelnote',1,'1'],
    ['Achtelnote',.5,'½'], ['Sechzehntelnote',.25,'¼'],
  ];
  const staffLine = y => '<path d="M12 '+y+'H248"/>';
  const clef = 'M138 121 C130 110 139 98 151 100 C164 102 168 117 161 128 C151 143 122 143 107 130 C91 115 102 96 119 83 C139 67 161 59 164 37 C166 24 159 14 153 18 C141 26 134 51 137 74 L156 171 C159 187 147 195 136 190 C127 187 124 181 127 176';
  let pitch = 0, sign = 0;
  const roundSize = 12;
  let round = [];
  let questionIndex = 0;
  let solved = 0;

  function drawStaff(index, alteration = 0) {
    const y = 110 - index * 6;
    const stem = y >= 74 ? 'M165 '+y+'v-30' : 'M151 '+y+'v30';
    return '<svg class="basic-staff" viewBox="0 0 260 128" role="img" aria-label="Notensystem mit einer Note im Violinschlüssel">'+
      '<g class="staff-lines">'+[50,62,74,86,98].map(staffLine).join('')+'</g>'+
      '<path class="small-clef" d="'+clef+'" transform="translate(-13 14) scale(.43 .60)"/>'+
      (index === 0 ? '<path class="ledger" d="M141 110h34"/>' : '')+
      (alteration ? '<text x="127" y="'+(y+6)+'" font-size="24">'+(alteration > 0 ? '♯' : '♭')+'</text>' : '')+
      '<ellipse class="note-head" cx="158" cy="'+y+'" rx="8" ry="5.6" transform="rotate(-16 158 '+y+')"/>'+
      '<path class="ledger" d="'+stem+'"/></svg>';
  }
  function displayPitch() {
    $('basic-staff').innerHTML = drawStaff(pitch,sign);
    $('basic-pitch').textContent = 'Der Ton heißt '+notes[pitch][sign === 1 ? 1 : sign === -1 ? 2 : 0]+'.';
    [...$('basic-notes').children].forEach((item,index) => item.setAttribute('aria-pressed', index === pitch));
    for (const item of $('basic-signs').querySelectorAll('[data-sign]')) {
      item.setAttribute('aria-pressed', Number(item.dataset.sign) === sign);
    }
  }
  notes.forEach(([name],index) => $('basic-notes').append(button(name, 'Zeige '+name, () => {
    pitch = index;
    displayPitch();
  })));
  $('basic-signs').addEventListener('click', event => {
    const target = event.target.closest('[data-sign]');
    if (!target) return;
    sign = Number(target.dataset.sign);
    displayPitch();
  });
  $('basic-hear').onclick = async () => {
    const current = generation;
    const midi = notes[pitch][3] + sign;
    if (await enablePiano() && current === generation) studioAudio.keys(midi,studioAudio.now()+.02,1);
  };
  function shuffle(items) {
    const result = [...items];
    for (let i = result.length-1; i > 0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [result[i],result[j]] = [result[j],result[i]];
    }
    return result;
  }
  const noteNameIndex = alteration => alteration > 0 ? 1 : alteration < 0 ? 2 : 0;
  function startRound() {
    const mode = $('quiz-mode').value;
    const alterations = {plain:[0],sharp:[1],flat:[-1],mixed:[0,1,-1]}[mode];
    const perType = roundSize / alterations.length;
    round = shuffle(alterations.flatMap(alteration => shuffle(notes.map((_,index) => index))
      .slice(0,perType).map(index => ({index,alteration}))));
    questionIndex = solved = 0;
    showQuestion();
  }
  function showQuestion() {
    const {index,alteration} = round[questionIndex];
    const nameIndex = noteNameIndex(alteration);
    const answer = notes[index][nameIndex];
    const options = new Set([answer,notes[index][0]]);
    if ($('quiz-mode').value === 'mixed' && alteration) options.add(notes[index][noteNameIndex(-alteration)]);
    for (const note of shuffle(notes)) {
      if (options.size >= 4) break;
      options.add(note[nameIndex]);
    }
    $('pitch-progress').textContent = 'Aufgabe '+(questionIndex+1)+' von '+round.length;
    $('pitch-next').textContent = questionIndex === round.length-1 ? 'Runde beenden' : 'Nächste Note';
    $('pitch-quiz-staff').innerHTML = drawStaff(index,alteration);
    $('pitch-answers').replaceChildren(...[...options].sort((a,b) => a.localeCompare(b,'de')).map(name => button(name,name, () => {
      if (name === answer) {
        solved++;
        for (const option of $('pitch-answers').children) option.disabled = true;
      }
      $('pitch-feedback').textContent = name === answer ? 'Richtig! Das ist '+name+'.' :
        alteration ? 'Bestimme zuerst den Stammton. Achte dann darauf, ob ein Kreuz ihn erhöht oder ein Be ihn erniedrigt.' :
          'Schau noch einmal. g′ liegt auf der zweiten Linie von unten. Zähle von dort die Linien und Zwischenräume.';
    })));
    $('pitch-feedback').textContent = 'Wähle den passenden Notennamen.';
  }
  $('pitch-next').onclick = () => {
    if (questionIndex === round.length) { startRound(); return; }
    questionIndex++;
    if (questionIndex < round.length) { showQuestion(); return; }
    $('pitch-progress').textContent = 'Runde abgeschlossen.';
    $('pitch-quiz-staff').replaceChildren();
    $('pitch-answers').replaceChildren();
    $('pitch-feedback').textContent = 'Du hast '+solved+' von '+round.length+' Noten richtig benannt.';
    $('pitch-next').textContent = 'Neue Runde';
  };
  $('quiz-mode').onchange = startRound;
  startRound();
  displayPitch();

  let pair, askHigher;
  function nextPair() {
    stop();
    const low = 60 + Math.floor(Math.random()*13);
    const high = low + 2 + Math.floor(Math.random()*8);
    pair = shuffle([low,high]);
    askHigher = Math.random() < .5;
    $('hear-question').textContent = askHigher ? 'Welcher Ton ist höher?' : 'Welcher Ton ist tiefer?';
    $('hear-feedback').textContent = 'Höre dir zuerst beide Töne an.';
    $('hear-a').disabled = $('hear-b').disabled = true;
  }
  $('hear-pair').onclick = async () => {
    stop();
    const current = generation;
    if (!await enablePiano() || current !== generation) return;
    const time = studioAudio.now() + .04;
    studioAudio.keys(pair[0],time,.55);
    studioAudio.keys(pair[1],time+.8,.55);
    $('hear-a').disabled = $('hear-b').disabled = false;
    $('hear-feedback').textContent = 'Welcher Ton passt zur Frage?';
  };
  function checkPair(index) {
    const right = askHigher ? pair[index] > pair[1-index] : pair[index] < pair[1-index];
    $('hear-feedback').textContent = right ? 'Richtig! Ton '+(index === 0 ? 'A' : 'B')+' ist '+(askHigher ? 'höher.' : 'tiefer.') :
      'Hör das Paar noch einmal. Achte darauf, ob der zweite Ton höher oder tiefer als der erste klingt.';
  }
  $('hear-a').onclick = () => checkPair(0);
  $('hear-b').onclick = () => checkPair(1);
  $('hear-next').onclick = nextPair;
  nextPair();

  function valueSymbol(duration) {
    return '<svg class="value-symbol" viewBox="0 0 56 50" aria-hidden="true">'+
      '<ellipse cx="22" cy="36" rx="'+(duration === 4 ? 9 : 7)+'" ry="5.5"'+(duration >= 2 ? ' class="open-head"' : '')+'/>'+
      (duration < 4 ? '<path d="M28 36V8"/>' : '')+
      (duration < 1 ? '<path d="M28 8q12 7 11 15"/>' : '')+
      (duration < .5 ? '<path d="M28 15q12 7 11 15"/>' : '')+'</svg>';
  }
  const filled = [];
  function displayBar() {
    const total = filled.reduce((sum,value) => sum + value,0);
    $('takt-meter').firstElementChild.style.width = 25 * total + '%';
    $('takt-meter').setAttribute('aria-valuenow', total);
    $('takt-feedback').textContent = total === 4 ? 'Genau richtig. Dein 4/4-Takt ist voll.' :
      total.toLocaleString('de-DE')+' von 4 Schlägen gefüllt.';
  }
  for (const [name,duration,count] of values) {
    const row = $('basic-values').insertRow();
    row.insertCell().innerHTML = valueSymbol(duration);
    row.insertCell().textContent = name;
    row.insertCell().textContent = count;
    row.insertCell().innerHTML = '<div class="takt-meter" aria-hidden="true"><span style="width:'+(duration*25)+'%"></span></div>';
    $('takt-values').append(button(name, name+' einsetzen', () => {
      if (filled.reduce((sum,value) => sum + value,0) + duration > 4) {
        $('takt-feedback').textContent = 'Diese Note passt nicht mehr hinein. Probiere einen kürzeren Notenwert.';
        return;
      }
      filled.push(duration);
      displayBar();
    }));
  }
  $('takt-back').onclick = () => { filled.pop(); displayBar(); };
  $('takt-clear').onclick = () => { filled.length = 0; displayBar(); };

  function boardMarkup(label, foreground) {
    const lines = [64,82,100,118,136].map(y => '<path d="M12 '+y+'H248"'+(y === 118 ? ' class="g-line"' : '')+'/>').join('');
    return '<svg viewBox="0 0 260 208" role="img" aria-label="'+label+'"><g class="staff-lines">'+lines+'</g>'+foreground+'</svg>';
  }
  const guideMarkup = '<path class="clef-guide" d="'+clef+'"/>';
  $('guided-clef').innerHTML = boardMarkup('Violinschlüssel zum Nachspuren',
    guideMarkup+'<path class="clef-ink" d="'+clef+'"/><circle class="clef-dot" r="8"/>');
  $('reference-clef').innerHTML = boardMarkup('Vorlage des Violinschlüssels', '<path class="clef-original" d="'+clef+'"/>');
  $('free-clef').innerHTML = boardMarkup('Zeichenfeld für den Violinschlüssel',
    '<path class="clef-overlay" d="'+clef+'" visibility="hidden"/><g class="ink-layer"></g>');
  const guidedBoard = $('guided-clef').querySelector('svg');
  const guide = guidedBoard.querySelector('.clef-guide');
  const ink = guidedBoard.querySelector('.clef-ink');
  const dot = guidedBoard.querySelector('.clef-dot');
  const guideLength = guide.getTotalLength();
  ink.style.strokeDasharray = guideLength;
  const radius = 19;
  let progress = 0, follower, pointer, demo = false, animation, previousTime = 0;
  function positionAt(svg,event) {
    return new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  }
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  function paintGuide() {
    const nextPoint = guide.getPointAtLength(progress);
    dot.setAttribute('cx',nextPoint.x);
    dot.setAttribute('cy',nextPoint.y);
    ink.style.strokeDashoffset = guideLength - progress;
  }
  function pauseGuide() {
    cancelAnimationFrame(animation);
    previousTime = 0;
  }
  function resetGuide() {
    pauseGuide();
    demo = false;
    follower = pointer = undefined;
    progress = 0;
    paintGuide();
    $('guided-feedback').textContent = 'Beginne auf dem farbigen Punkt.';
  }
  function advance(time) {
    const seconds = previousTime ? Math.min(.05,(time-previousTime)/1000) : 0;
    previousTime = time;
    const close = follower && distance(follower,guide.getPointAtLength(progress)) <= radius;
    if (!demo && !close) {
      $('guided-feedback').textContent = 'Der Punkt wartet. Setze den Finger wieder auf ihn.';
      pauseGuide();
      return;
    }
    progress = Math.min(guideLength, progress + seconds * (demo ? 84 : 62));
    paintGuide();
    if (progress === guideLength) {
      $('guided-feedback').textContent = demo ? 'Jetzt bist du dran. Tippe auf „Von vorn“.' : 'Geschafft! Die Schleife umschließt die G-Linie.';
      demo = false;
      return;
    }
    animation = requestAnimationFrame(advance);
  }
  function continueGuide() {
    if (!follower || progress === guideLength || distance(follower,guide.getPointAtLength(progress)) > radius) return;
    if (previousTime) return;
    cancelAnimationFrame(animation);
    $('guided-feedback').textContent = 'Bleib beim Punkt.';
    animation = requestAnimationFrame(advance);
  }
  guidedBoard.onpointerdown = event => {
    if (demo || pointer !== undefined || event.button !== 0 || progress === guideLength) return;
    follower = positionAt(guidedBoard,event);
    if (distance(follower,guide.getPointAtLength(progress)) > radius) return;
    pointer = event.pointerId;
    guidedBoard.setPointerCapture(pointer);
    continueGuide();
  };
  guidedBoard.onpointermove = event => {
    if (event.pointerId !== pointer) return;
    follower = positionAt(guidedBoard,event);
    continueGuide();
  };
  guidedBoard.onlostpointercapture = event => {
    if (event.pointerId !== pointer) return;
    pointer = follower = undefined;
    pauseGuide();
    if (progress < guideLength) $('guided-feedback').textContent = 'Tippe wieder auf den Punkt, um weiterzumachen.';
  };
  $('clef-demo').onclick = () => {
    resetGuide();
    demo = true;
    $('guided-feedback').textContent = 'Achte darauf, wie der Weg um die G-Linie führt.';
    animation = requestAnimationFrame(advance);
  };
  $('clef-reset').onclick = resetGuide;
  paintGuide();

  const freeBoard = $('free-clef').querySelector('svg');
  const overlay = freeBoard.querySelector('.clef-overlay');
  const inkLayer = freeBoard.querySelector('.ink-layer');
  const strokes = [];
  let drawing, drawingPointer;
  function appendInk(event) {
    const point = positionAt(freeBoard,event);
    if (point.x < 0 || point.x > 260 || point.y < 0 || point.y > 208 ||
        drawing.points.length >= 1000 || (drawing.points.length && distance(point,drawing.points.at(-1)) < 1)) return;
    drawing.points.push(point);
    drawing.path.setAttribute('points', drawing.points.map(p => p.x.toFixed(1)+','+p.y.toFixed(1)).join(' '));
  }
  freeBoard.onpointerdown = event => {
    if (drawing || event.button !== 0 || strokes.length >= 30) return;
    drawingPointer = event.pointerId;
    freeBoard.setPointerCapture(drawingPointer);
    overlay.setAttribute('visibility','hidden');
    const path = document.createElementNS('http://www.w3.org/2000/svg','polyline');
    path.setAttribute('class','clef-ink');
    drawing = {path,points:[]};
    strokes.push(drawing);
    inkLayer.append(path);
    appendInk(event);
    $('free-feedback').textContent = 'Wenn du fertig bist, tippe auf „Vergleichen“.';
  };
  freeBoard.onpointermove = event => { if (event.pointerId === drawingPointer) appendInk(event); };
  freeBoard.onlostpointercapture = event => {
    if (event.pointerId === drawingPointer) drawing = drawingPointer = undefined;
  };
  $('clef-clear').onclick = () => {
    drawing = drawingPointer = undefined;
    strokes.length = 0;
    inkLayer.replaceChildren();
    overlay.setAttribute('visibility','hidden');
    $('free-feedback').textContent = 'Zeichne zuerst im rechten Feld.';
  };
  const template = Array.from({length:96},(_,index) => guide.getPointAtLength(guideLength*index/95));
  function segmentDistance(point,a,b) {
    const dx = b.x-a.x, dy = b.y-a.y;
    const ratio = Math.min(1,Math.max(0,((point.x-a.x)*dx+(point.y-a.y)*dy)/(dx*dx+dy*dy)));
    return distance(point,{x:a.x+dx*ratio,y:a.y+dy*ratio});
  }
  $('clef-compare').onclick = () => {
    const segments = strokes.flatMap(({points}) => points.slice(1).map((point,index) => [points[index],point]));
    if (!segments.length) {
      $('free-feedback').textContent = 'Zeichne zuerst deinen Violinschlüssel im rechten Feld.';
      return;
    }
    overlay.setAttribute('visibility','visible');
    const missing = template.filter(point => !segments.some(([a,b]) => segmentDistance(point,a,b) <= 13));
    const regions = [
      [point => point.y < 78,'Führe die obere Schleife höher oder rücke sie näher an die gestrichelte Vorlage.'],
      [point => point.y >= 78 && point.y < 148,'Setze die runde Schleife um die markierte G-Linie und vergleiche ihre Breite.'],
      [point => point.y >= 148,'Ziehe den langen Strich unter die Notenlinien und führe ihn am Ende zum kleinen Haken.'],
    ];
    const weakest = regions.map(([test,tip]) => ({tip, ratio:missing.filter(test).length/template.filter(test).length}))
      .sort((a,b) => b.ratio-a.ratio)[0];
    const stray = segments.filter(([a]) => !template.some(point => distance(point,a) <= 17)).length / segments.length;
    const tip = weakest.ratio > .24 ? weakest.tip : stray > .30 ?
      'Du hast die Hauptform getroffen. Schau, wo deine Linie von der gestrichelten Vorlage wegführt, und versuche es dort etwas enger.' :
      'Deine Schleifen und der Haken liegen nah an der Vorlage. Zeichne die Form noch einmal möglichst in einem Zug.';
    $('free-feedback').textContent = 'Die gestrichelte Linie ist die Vorlage. '+tip;
  };
  for (const item of document.querySelectorAll('[data-studio]:not([data-studio="basics"])')) {
    item.addEventListener('click', resetGuide);
  }
})();
