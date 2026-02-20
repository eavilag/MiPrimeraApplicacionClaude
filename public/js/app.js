document.addEventListener('DOMContentLoaded', function () {

  /* Copy to clipboard */
  document.querySelectorAll('.copy-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy');
      if (!text) return;

      navigator.clipboard.writeText(text).then(function () {
        var original = btn.textContent;
        btn.textContent = 'Copiado';
        btn.classList.add('copied');
        setTimeout(function () {
          btn.textContent = original;
          btn.classList.remove('copied');
        }, 2000);
      }).catch(function () {
        var codeEl = btn.previousElementSibling;
        if (codeEl) {
          var range = document.createRange();
          range.selectNodeContents(codeEl);
          var sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
        }
      });
    });
  });

  /* Auto-dismiss success alerts */
  document.querySelectorAll('.alert--ok').forEach(function (el) {
    setTimeout(function () {
      el.style.transition = 'opacity .35s ease, transform .35s ease';
      el.style.opacity = '0';
      el.style.transform = 'translateY(-8px)';
      setTimeout(function () { el.remove(); }, 350);
    }, 4500);
  });

  /* Uppercase code input */
  var codeInput = document.querySelector('.input--code');
  if (codeInput) {
    codeInput.addEventListener('input', function () {
      var pos = this.selectionStart;
      this.value = this.value.toUpperCase();
      this.setSelectionRange(pos, pos);
    });
  }

});
