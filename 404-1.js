const go = () => { location.href = 'index.html' + ($('q').value.trim() ? '?q=' + encodeURIComponent($('q').value.trim()) : ''); };
      $('go').onclick = go;
      $('q').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
