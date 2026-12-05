(function () {
  // Menu lateral (mobile)
  var btn = document.getElementById('menuBtn');
  var sidebar = document.getElementById('sidebar');
  if (btn && sidebar) {
    btn.addEventListener('click', function () { sidebar.classList.toggle('aberto'); });
    document.addEventListener('click', function (e) {
      if (sidebar.classList.contains('aberto') && !sidebar.contains(e.target) && e.target !== btn) sidebar.classList.remove('aberto');
    });
  }

  // Confirmação em formulários destrutivos
  document.querySelectorAll('form[data-confirm]').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      if (!window.confirm(f.getAttribute('data-confirm'))) e.preventDefault();
    });
  });

  // Selects que enviam o formulário ao mudar
  document.querySelectorAll('form.auto-submit select').forEach(function (s) {
    s.addEventListener('change', function () { s.form.submit(); });
  });

  // Alertas somem sozinhos
  var alerta = document.querySelector('.main > .alerta');
  if (alerta) setTimeout(function () { alerta.style.display = 'none'; }, 7000);

  // Sino de notificações: cadastros pendentes (admin) + avisos do usuário
  var csrfMeta = document.querySelector('meta[name="csrf-token"]');
  var csrf = csrfMeta ? csrfMeta.content : '';
  var sino = document.getElementById('sino');
  if (sino) {
    var sBtn = document.getElementById('sinoBtn'), sPainel = document.getElementById('sinoPainel');
    var sBadge = document.getElementById('sinoBadge'), sLista = document.getElementById('sinoLista'), sLimpar = document.getElementById('sinoLimpar');
    var ultimoTotal = Number(sino.dataset.total) || 0;
    var ago = function (iso) {
      var min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
      if (min < 1) return 'agora mesmo';
      if (min < 60) return 'há ' + min + ' min';
      var h = Math.round(min / 60);
      if (h < 24) return 'há ' + h + ' h';
      var d = Math.round(h / 24);
      return 'há ' + d + (d === 1 ? ' dia' : ' dias');
    };
    var el = function (tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
    var post = function (url) {
      return fetch(url, { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'X-CSRF-Token': csrf, Accept: 'application/json' } });
    };
    var formAcao = function (id, acao, rotulo, cls, confirma) {
      var f = el('form', 'inline'); f.method = 'post'; f.action = '/usuarios/' + id + '/' + acao;
      var t = el('input'); t.type = 'hidden'; t.name = '_csrf'; t.value = csrf; f.appendChild(t);
      var h = el('input'); h.type = 'hidden'; h.name = 'voltar'; h.value = location.pathname + location.search; f.appendChild(h);
      var b = el('button', 'btn btn-sm ' + cls, rotulo); b.type = 'submit'; f.appendChild(b);
      if (confirma) f.addEventListener('submit', function (e) { if (!window.confirm(confirma)) e.preventDefault(); });
      return f;
    };
    var tituloSecao = function (txt) { return el('div', 'sino-secao', txt); };
    var desenhar = function (dados) {
      sLista.textContent = '';
      if (dados.cadastros && dados.cadastros.length) {
        sLista.appendChild(tituloSecao('Cadastros aguardando aprovação'));
        dados.cadastros.forEach(function (u) {
          var it = el('div', 'sino-item sino-cadastro');
          it.appendChild(el('span', 'avatar', (u.nome || '?').trim().charAt(0).toUpperCase()));
          var corpo = el('div', 'sino-corpo');
          corpo.appendChild(el('strong', '', u.nome));
          corpo.appendChild(el('small', '', 'criou uma conta · ' + ago(u.quando)));
          corpo.appendChild(el('small', 'sino-email', u.email));
          var ac = el('div', 'sino-acoes');
          ac.appendChild(formAcao(u.id, 'aprovar', 'Aprovar', 'btn-primario'));
          ac.appendChild(formAcao(u.id, 'recusar', 'Recusar', 'btn-perigo', 'Recusar e remover o cadastro de ' + u.nome + '?'));
          corpo.appendChild(ac); it.appendChild(corpo); sLista.appendChild(it);
        });
        if (dados.totalCadastros > dados.cadastros.length) {
          var mais = el('a', 'sino-mais', 'Ver todos os ' + dados.totalCadastros + ' cadastros pendentes'); mais.href = '/usuarios'; sLista.appendChild(mais);
        }
      }
      if (dados.itens && dados.itens.length) {
        sLista.appendChild(tituloSecao('Avisos'));
        dados.itens.forEach(function (n) {
          var a = el('a', 'sino-item sino-aviso' + (n.lida ? ' lida' : ''));
          a.href = n.link || '#';
          a.appendChild(el('span', 'sino-ponto'));
          var corpo = el('div', 'sino-corpo');
          corpo.appendChild(el('strong', '', n.titulo));
          if (n.mensagem) corpo.appendChild(el('small', '', n.mensagem));
          corpo.appendChild(el('small', 'sino-quando', ago(n.quando)));
          a.appendChild(corpo);
          a.addEventListener('click', function () { if (!n.lida) post('/notificacoes/' + n.id + '/lida'); });
          sLista.appendChild(a);
        });
      }
      if (!sLista.children.length) sLista.appendChild(el('p', 'sino-vazio', 'Nenhuma notificação por enquanto.'));
      sLimpar.hidden = !dados.naoLidas;
      sBadge.hidden = !dados.total;
      sBadge.textContent = dados.total > 99 ? '99+' : dados.total;
      if (dados.total > ultimoTotal) { sBtn.classList.remove('toca'); void sBtn.offsetWidth; sBtn.classList.add('toca'); }
      ultimoTotal = dados.total;
    };
    var buscar = function () {
      if (document.hidden) return;
      fetch('/notificacoes', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) { if (d) desenhar(d); })
        .catch(function () { /* offline: ignora */ });
    };
    var abrir = function (sim) {
      sPainel.hidden = !sim; sBtn.setAttribute('aria-expanded', sim ? 'true' : 'false');
      if (sim) buscar();
    };
    sLimpar.addEventListener('click', function () { post('/notificacoes/lidas').then(buscar); });
    sBtn.addEventListener('click', function (e) { e.stopPropagation(); abrir(sPainel.hidden); });
    document.addEventListener('click', function (e) { if (!sPainel.hidden && !sino.contains(e.target)) abrir(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sPainel.hidden) { abrir(false); sBtn.focus(); } });
    document.addEventListener('visibilitychange', buscar);
    buscar();
    setInterval(buscar, 30000);
  }

  // Copiar link (ex.: link de nova senha)
  document.querySelectorAll('[data-copiar]').forEach(function (b) {
    var campo = document.querySelector(b.getAttribute('data-copiar'));
    if (!campo) return;
    campo.addEventListener('focus', function () { campo.select(); });
    b.addEventListener('click', function () {
      campo.select();
      var ok = function () { var t = b.textContent; b.textContent = 'Copiado!'; setTimeout(function () { b.textContent = t; }, 1800); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(campo.value).then(ok, function () { document.execCommand('copy'); ok(); });
      else { document.execCommand('copy'); ok(); }
    });
  });

  // Imagem para compartilhar (resultado / escalação): prévia em diálogo, PNG via canvas
  var dlg = document.getElementById('dlgImagem');
  if (dlg) {
    var dImg = document.getElementById('dlgImg'), dTitulo = document.getElementById('dlgTitulo');
    var urlAtual = '', nomeArq = 'arena-da-fe.png';
    var gerarPng = function () {
      return fetch(urlAtual, { credentials: 'same-origin' }).then(function (r) { return r.text(); }).then(function (svg) {
        return new Promise(function (resolve, reject) {
          var blobSvg = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
          var u = URL.createObjectURL(blobSvg), im = new Image();
          im.onload = function () {
            var c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
            c.getContext('2d').drawImage(im, 0, 0, 1080, 1350); URL.revokeObjectURL(u);
            c.toBlob(function (b) { b ? resolve(b) : reject(new Error('png')); }, 'image/png');
          };
          im.onerror = function () { URL.revokeObjectURL(u); reject(new Error('img')); };
          im.src = u;
        });
      });
    };
    document.querySelectorAll('[data-compartilhar]').forEach(function (b) {
      b.addEventListener('click', function () {
        urlAtual = b.getAttribute('data-compartilhar');
        nomeArq = 'arena-da-fe-' + (b.getAttribute('data-titulo') || 'imagem').toLowerCase().replace(/[^a-z]/g, '') + '.png';
        dTitulo.textContent = b.getAttribute('data-titulo') || 'Imagem';
        dImg.src = urlAtual + (urlAtual.indexOf('?') > -1 ? '&' : '?') + 't=' + Date.now();
        if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      });
    });
    document.getElementById('dlgFechar').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    document.getElementById('dlgBaixar').addEventListener('click', function () {
      gerarPng().then(function (b) {
        var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nomeArq;
        document.body.appendChild(a); a.click(); a.remove();
      });
    });
    document.getElementById('dlgCompartilhar').addEventListener('click', function () {
      gerarPng().then(function (b) {
        var arq = new File([b], nomeArq, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [arq] })) return navigator.share({ files: [arq], title: 'Arena da Fé' });
        var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nomeArq; // sem compartilhamento nativo: baixa
        document.body.appendChild(a); a.click(); a.remove();
      }).catch(function () { /* cancelado */ });
    });
  }

  // Gráfico de artilheiros (Chart.js via CDN; ignorado se estiver offline)
  var cv = document.getElementById('graficoArtilheiros');
  if (cv && window.Chart) {
    try {
      new Chart(cv, {
        type: 'bar',
        data: {
          labels: JSON.parse(cv.dataset.labels),
          datasets: [{ label: 'Gols', data: JSON.parse(cv.dataset.values), backgroundColor: '#facc15', borderColor: '#dc2626', borderWidth: 2, borderRadius: 6 }]
        },
        options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }
      });
    } catch (e) { /* ignora */ }
  }
})();
