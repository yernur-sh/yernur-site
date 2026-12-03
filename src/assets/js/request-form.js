// Project-request form: progressive enhancement.
// Validates in the browser, then opens a pre-filled public GitHub issue.
// Nothing is stored; the text goes only to GitHub, inside the issue link that opens.
// Messages come from data-* attributes rendered per language by scripts/build.mjs.

export const ISSUE_URL = 'https://github.com/yernur-sh/yernur-site/issues/new';
export const PROJECT_TYPES = ['website', 'mobile', 'other'];
export const LIMITS = {
  nameMin: 2,
  nameMax: 80,
  descriptionMin: 20,
  descriptionMax: 1000,
  titleMax: 120,
  // GitHub accepts about 8 KB of URL. Cyrillic takes 6 URL characters per letter (2 UTF-8 bytes, %XX each), and
  // 8000 is enough for a 1000-character Cyrillic description with an 80-character Cyrillic name (U-13), so a valid
  // kk/ru/en request is never shortened. Only text with many 3- or 4-byte characters (e.g. emoji) can still be cut.
  urlMax: 8000,
};

/** Count user-perceived characters (so Kazakh/emoji are not counted twice). */
function length(text) {
  return [...text].length;
}

/**
 * Validate form values.
 * @param {{name?: string, type?: string, description?: string}} values
 * @returns {{valid: boolean, errors: Record<string, string>}} errors map field -> message code
 */
export function validate(values, limits = LIMITS) {
  const name = String(values?.name ?? '').trim();
  const type = String(values?.type ?? '').trim();
  const description = String(values?.description ?? '').trim();
  const errors = {};

  if (name === '') errors.name = 'nameRequired';
  else if (length(name) < limits.nameMin) errors.name = 'nameTooShort';
  else if (length(name) > limits.nameMax) errors.name = 'nameTooLong';

  if (!PROJECT_TYPES.includes(type)) errors.type = 'typeRequired';

  if (description === '') errors.description = 'descriptionRequired';
  else if (length(description) < limits.descriptionMin) errors.description = 'descriptionTooShort';
  else if (length(description) > limits.descriptionMax) errors.description = 'descriptionTooLong';

  return { valid: Object.keys(errors).length === 0, errors };
}

function truncate(text, max) {
  const chars = [...text];
  return chars.length <= max ? text : chars.slice(0, Math.max(0, max - 1)).join('') + '…';
}

/**
 * Build the GitHub "new issue" URL with a URL-encoded title and body.
 * The body is shortened until the whole URL fits in limits.urlMax characters.
 * @param {{name: string, type: string, description: string}} values (already validated)
 * @param {{titlePrefix: string, name: string, type: string, description: string, footer: string, typeLabel?: string}} labels
 */
export function buildIssueUrl(values, labels, limits = LIMITS) {
  const name = String(values.name ?? '').trim();
  const description = String(values.description ?? '').trim();
  const typeText = labels.typeLabel || String(values.type ?? '').trim();
  const title = truncate(`${labels.titlePrefix}: ${typeText} — ${name}`, limits.titleMax);

  const makeUrl = (desc) => {
    const body = [
      `**${labels.name}:** ${name}`,
      `**${labels.type}:** ${typeText}`,
      '',
      `**${labels.description}:**`,
      desc,
      '',
      '---',
      labels.footer,
    ].join('\n');
    const params = new URLSearchParams({ title, body });
    return `${ISSUE_URL}?${params.toString().replace(/\+/g, '%20')}`;
  };

  let desc = description;
  let url = makeUrl(desc);
  while (url.length > limits.urlMax && desc.length > 0) {
    const nextLength = Math.floor([...desc].length * 0.8);
    desc = nextLength < 2 ? '' : truncate(desc, nextLength);
    url = makeUrl(desc);
  }
  return url;
}

// ---------- DOM wiring (browser only) ----------

const MESSAGE_ATTR = {
  nameRequired: 'msgNameRequired',
  nameTooShort: 'msgNameTooShort',
  nameTooLong: 'msgNameTooLong',
  typeRequired: 'msgTypeRequired',
  descriptionRequired: 'msgDescriptionRequired',
  descriptionTooShort: 'msgDescriptionTooShort',
  descriptionTooLong: 'msgDescriptionTooLong',
};

function setFieldError(form, field, message) {
  const input = form.elements.namedItem(field);
  const error = form.querySelector(`#req-${field}-error`);
  if (!input || !error) return;
  if (message) {
    input.setAttribute('aria-invalid', 'true');
    error.textContent = message;
    error.hidden = false;
  } else {
    input.removeAttribute('aria-invalid');
    error.textContent = '';
    error.hidden = true;
  }
}

function showStatus(status, parts) {
  status.replaceChildren();
  for (const part of parts) {
    const p = document.createElement('p');
    if (part.href) {
      p.append(document.createTextNode(`${part.intro} `));
      const a = document.createElement('a');
      a.href = part.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = part.text;
      p.append(a);
    } else {
      p.textContent = part.text;
      if (part.className) p.className = part.className;
    }
    status.append(p);
  }
}

export function initRequestForm(form) {
  const data = form.dataset;
  const status = form.querySelector('#req-status');
  const submit = form.querySelector('button[type="submit"]');
  const fields = ['name', 'type', 'description'];

  form.noValidate = true;
  if (submit) submit.disabled = false;
  // The form works now, so the "needs JavaScript / open an issue directly" fallback is no longer needed.
  const fallback = form.ownerDocument.getElementById('req-fallback');
  if (fallback) fallback.hidden = true;

  const readValues = () => Object.fromEntries(fields.map((f) => [f, form.elements.namedItem(f)?.value ?? '']));

  for (const field of fields) {
    const input = form.elements.namedItem(field);
    input?.addEventListener(field === 'type' ? 'change' : 'input', () => {
      if (input.getAttribute('aria-invalid') === 'true') {
        const code = validate(readValues()).errors[field];
        setFieldError(form, field, code ? data[MESSAGE_ATTR[code]] : '');
      }
    });
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const values = readValues();
    const { valid, errors } = validate(values);
    for (const field of fields) {
      setFieldError(form, field, errors[field] ? data[MESSAGE_ATTR[errors[field]]] : '');
    }
    if (!valid) {
      showStatus(status, [{ text: data.msgSummary, className: 'status--error' }]);
      const first = fields.find((f) => errors[f]);
      form.elements.namedItem(first)?.focus();
      return;
    }
    const select = form.elements.namedItem('type');
    const url = buildIssueUrl(values, {
      titlePrefix: data.issueTitlePrefix,
      name: data.issueName,
      type: data.issueType,
      description: data.issueDescription,
      footer: data.issueFooter,
      typeLabel: select?.selectedOptions?.[0]?.textContent?.trim(),
    });
    window.open(url, '_blank', 'noopener,noreferrer');
    showStatus(status, [
      { text: data.msgSuccess, className: 'status--ok' },
      { intro: data.msgSuccessLinkIntro, href: url, text: data.msgSuccessLink },
    ]);
  });
}

if (typeof document !== 'undefined') {
  const form = document.getElementById('request-form');
  if (form) initRequestForm(form);
}
