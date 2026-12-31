// 切換分頁後通知各工具重新計算尺寸（虛擬捲動、左右框同步等）
      document
        .querySelectorAll('.tabs [data-pane]')
        .forEach(b => b.addEventListener('click', () => setTimeout(() => window.dispatchEvent(new Event('resize')), 0)));
