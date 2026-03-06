function getPath(obj, path) {
  return path.split('.').reduce((acc, key) => (acc && key in acc ? acc[key] : undefined), obj);
}

function getFallbackContent() {
  return window.TRISECTA_CONTENT || {};
}

async function loadContentData() {
  try {
    const response = await fetch('./content.json', { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`Content fetch failed with status ${response.status}`);
    }
    return await response.json();
  } catch (_error) {
    return getFallbackContent();
  }
}

function populateText(content) {
  document.querySelectorAll('[data-text]').forEach((element) => {
    const value = getPath(content, element.dataset.text);
    if (typeof value === 'string' && value.trim()) {
      element.textContent = value;
    }
  });
}

function populateWhyChoose(content) {
  const list = document.querySelector('[data-list="whyChoose"]');
  if (!list) return;

  const items = content.company && Array.isArray(content.company.whyChoose) ? content.company.whyChoose : [];
  if (!items.length) return;

  list.innerHTML = '';
  items.forEach((item) => {
    const li = document.createElement('li');
    li.textContent = item;
    list.appendChild(li);
  });
}

function populateServices(content) {
  document.querySelectorAll('[data-list="services"]').forEach((container) => {
    const items = Array.isArray(content.services) ? content.services : [];
    if (!items.length) return;

    container.innerHTML = '';
    items.forEach((service) => {
      const article = document.createElement('article');
      article.className = 'service card reveal';
      article.innerHTML = `
        <h3>${service.title || ''}</h3>
        <p><strong>${service.summary || ''}</strong></p>
        <p>${service.details || ''}</p>
      `;
      container.appendChild(article);
    });
  });
}

function populateProjects(content) {
  document.querySelectorAll('[data-list="projects"]').forEach((container) => {
    const items = Array.isArray(content.projects) ? content.projects : [];
    if (!items.length) return;

    container.innerHTML = '';
    items.forEach((project) => {
      const article = document.createElement('article');
      article.className = 'project reveal';
      article.innerHTML = `
        <h3>${project.name || ''}</h3>
        <p><strong>${project.category || ''}</strong></p>
        <p>${project.summary || ''}</p>
        <p><strong>Impact:</strong> ${project.result || ''}</p>
      `;
      container.appendChild(article);
    });
  });
}

function populateProcess(content) {
  document.querySelectorAll('[data-list="process"]').forEach((container) => {
    const items = Array.isArray(content.process) ? content.process : [];
    if (!items.length) return;

    container.innerHTML = '';
    items.forEach((item, index) => {
      const article = document.createElement('article');
      article.className = 'process-item reveal';
      article.innerHTML = `
        <h3>${String(index + 1).padStart(2, '0')} - ${item.step || ''}</h3>
        <p>${item.description || ''}</p>
      `;
      container.appendChild(article);
    });
  });
}

function populateValues(content) {
  const container = document.querySelector('[data-list="values"]');
  if (!container) return;

  const items = content.about && Array.isArray(content.about.values) ? content.about.values : [];
  if (!items.length) return;

  container.innerHTML = '';
  items.forEach((value) => {
    const article = document.createElement('article');
    article.className = 'value reveal';
    article.innerHTML = `<h3>${value}</h3><p>Embedded in every client engagement and delivery cycle.</p>`;
    container.appendChild(article);
  });
}

function populateContact(content) {
  const contact = content.contact || {};
  const phone = contact.phone || '';
  const email = contact.email || '';
  const whatsapp = contact.whatsapp || '';
  const instagram = contact.instagram || '#';

  document.querySelectorAll('[data-contact="phone"]').forEach((element) => {
    if (phone) element.textContent = phone;
    if (element.tagName === 'A' && phone) element.setAttribute('href', `tel:${phone}`);
  });

  document.querySelectorAll('[data-contact="email"]').forEach((element) => {
    if (email) element.textContent = email;
    if (element.tagName === 'A' && email) element.setAttribute('href', `mailto:${email}`);
  });

  document.querySelectorAll('[data-contact="whatsapp"]').forEach((element) => {
    if (whatsapp) element.setAttribute('href', `https://wa.me/${whatsapp}`);
  });

  document.querySelectorAll('[data-contact="instagram"]').forEach((element) => {
    element.setAttribute('href', instagram);
  });
}

function setSeo(content) {
  const seo = content.seo || {};
  if (seo.defaultTitle) {
    document.title = seo.defaultTitle;
  }

  const description = document.querySelector('meta[name="description"]');
  if (description && seo.defaultDescription) {
    description.setAttribute('content', seo.defaultDescription);
  }
}

function initMenu() {
  const button = document.querySelector('[data-menu-btn]');
  const nav = document.querySelector('[data-nav]');
  if (!button || !nav) return;

  button.addEventListener('click', () => {
    nav.classList.toggle('open');
    button.setAttribute('aria-expanded', String(nav.classList.contains('open')));
  });
}

function markActiveNav() {
  const current = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('[data-nav-link]').forEach((link) => {
    const href = link.getAttribute('href') || '';
    const path = href.split('/').pop() || 'index.html';
    if (path === current || (current === '' && path === 'index.html')) {
      link.classList.add('active');
    }
  });
}

function initReveal() {
  if (!('IntersectionObserver' in window)) {
    document.querySelectorAll('.reveal').forEach((element) => element.classList.add('visible'));
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.16 });

  document.querySelectorAll('.reveal').forEach((element) => observer.observe(element));
}

async function loadContent() {
  const content = await loadContentData();
  setSeo(content);
  populateText(content);
  populateWhyChoose(content);
  populateServices(content);
  populateProjects(content);
  populateProcess(content);
  populateValues(content);
  populateContact(content);
  initReveal();
}

document.addEventListener('DOMContentLoaded', () => {
  try {
    initMenu();
    markActiveNav();
    loadContent();
  } catch (error) {
    console.error('TriSecta content loader error:', error);
  }
});
