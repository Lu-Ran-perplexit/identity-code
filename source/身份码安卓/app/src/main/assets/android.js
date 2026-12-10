(() => {
  // Each strip is a complete, pre-rendered label from the approved preview.
  // Keep the original text in the DOM for TalkBack, button names and selection.
  const style = document.createElement('style');
  style.textContent = `
    .reference-word {
      display:inline-block; flex:none; vertical-align:top; white-space:pre; overflow:hidden;
      color:transparent; background-size:100% 100%; background-repeat:no-repeat;
    }
    #screen-title { display:flex; align-items:center }
    #hint { display:flex; justify-content:center; align-items:center }
    #feedback > span { display:flex; align-items:center }
  `;
  document.head.append(style);

  function applyLettering(element) {
    for (const node of Array.from(element.childNodes)) {
      if (node.nodeType !== Node.TEXT_NODE) continue;
      const text = node.textContent.trim();
      const word = referenceLettering[text];
      if (!word) continue;
      const span = document.createElement('span');
      span.className = 'reference-word';
      span.style.width = word.w + 'em';
      span.style.height = word.h + 'em';
      span.style.backgroundImage = 'url(data:image/png;base64,' + word.png + ')';
      span.textContent = text;
      node.replaceWith(span);
    }
  }

  const labels = document.querySelectorAll('#screen-title,#appearance,#menu button,#hint,#feedback>span,#retry');
  labels.forEach(applyLettering);
  const observer = new MutationObserver(records => {
    for (const record of records) applyLettering(record.target);
  });
  for (const element of document.querySelectorAll('#hint,#feedback>span,#retry'))
    observer.observe(element, {childList:true});

  window.identityHost = {
    pause() {
      if (typeof motionApp !== 'undefined' && motionApp) motionApp.suspend();
    },
    resume() {
      if (typeof motionApp === 'undefined' || !motionApp || document.hidden) return;
      motionApp.last = timeNow();
      motionApp.rack.scheduleWind(motionApp.last, true);
      motionApp.wake();
    },
    back() {
      if (typeof motionApp === 'undefined' || !motionApp) return false;
      if (!motionApp.menu.hidden) { motionApp.toggleMenu(false); return true; }
      if (motionApp.gesture) { motionApp.cancelGesture(); return true; }
      if (!motionApp.feedback.hidden) { motionApp.hideFeedback(); return true; }
      return false;
    }
  };
})();
