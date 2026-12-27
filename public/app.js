const app = document.querySelector('#app');
const words = {
  CUSTOMER_NOT_REACHABLE: 'Customer unreachable', ADDRESS_ISSUE: 'Address issue', COD_NOT_READY: 'COD unavailable',
  CUSTOMER_REFUSED: 'Customer refused', FUTURE_DELIVERY_REQUESTED: 'Later delivery requested',
  open: 'Open', human: 'With operator', handoff: 'Needs handoff', resolved: 'Resolved', closed: 'Closed', opted_out: 'Opted out',
  en: 'English', hinglish: 'Hinglish', hi: 'हिन्दी', ta: 'தமிழ்', reattempt: 'Re-attempt', address_update: 'Correct address',
  prepaid: 'Switch to prepaid', rto: 'Confirm return'
};
const getWord = name => words[name] ?? name;
const alerts = {
  ops_login_required: 'Sign in to see the operations queue.',
  invalid_ops_login: 'Check the operator name and password.',
  outreach_suppressed: 'This customer has opted out.',
  conversation_not_found: 'This chat link is invalid or unavailable.',
  conversation_closed: 'This conversation has closed.',
  takeover_required: 'Take over the conversation before replying.',
  restricted_promise: 'That reply refers to a discount, refund, or free delivery. Edit it before sending.',
  invalid_slot: 'Choose today or one of the next three days, excluding Sunday.',
  invalid_pincode: 'Enter a serviceable six-digit pincode.',
  address_incomplete: 'Enter the house or street address, landmark, and city.',
  tms_rate_limited: 'The transport system is busy. Please try again shortly.',
  write_in_progress: 'The update is still processing. Please retry shortly.',
  tms_response_unavailable: 'The transport system has not confirmed the update. Please retry shortly.',
  demo_busy: 'The demo is busy. Please try again later.',
  workspace_busy: 'The judging workspace limit has been reached. Please try again later.',
  invalid_demo_scenario: 'Choose a valid delivery issue and language.'
};

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'value') node.value = value;
    else if (key === 'checked') node.checked = value;
    else if (value !== false && value !== undefined && value !== null) node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().map(child => child instanceof Node ? child : document.createTextNode(String(child ?? ''))));
  return node;
}
const link = (text, href, css = 'button') => el('a', { class: css, href }, text);
const button = (text, onClick, primary) => el('button', { type: 'button', onclick: onClick, class: primary ? 'primary' : '' }, text);
const label = (text, input) => el('label', { class: 'label' }, text, input);
const note = () => el('div', { class: 'error', role: 'status' });
const displayError = error => alerts[error.message] ?? (error.status >= 500 ? 'Temporarily unavailable. Please try again.' : 'The request could not be completed.');
const time = number => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(number));
const badge = status => el('span', { class: `pill ${status}` }, getWord(status));
const percent = value => value === null || value === undefined ? '—' : `${(value * 100).toFixed(1)}%`;
const number = value => value === null || value === undefined ? '—' : new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(value);

async function request(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(result.error ?? 'request_failed'), { status: response.status });
  return result;
}
function screen(section, content) {
  app.replaceChildren(el('header', { class: 'top' },
    el('a', { href: '/', class: 'mark' }, el('span', {}, 'D'), 'Dellivery'), el('div', { class: 'section' }, section)), content);
  app.setAttribute('aria-busy', 'false');
}
function select(options, all, onChange) {
  const items = options.map(option => el('option', { value: option }, getWord(option)));
  if (all) items.unshift(el('option', { value: '' }, all));
  return el('select', { 'aria-label': all ?? 'Choose an option', onchange: onChange ?? (() => {}) }, items);
}
function renderMessages(container, messages) {
  const previous = container.dataset.last;
  const last = String(messages.at(-1)?.sequence ?? 0);
  if (previous === last) return;
  container.dataset.last = last;
  container.replaceChildren(...messages.map(item => el('div', { class: `message ${item.author}` },
    el('small', {}, item.author === 'customer' ? 'Customer' : item.author === 'operator' ? 'Ops desk' : 'Dellivery', ' · ', time(item.at)), item.text)));
  container.scrollTop = container.scrollHeight;
}
function every(ms, fn) {
  setInterval(() => { if (!document.hidden) void fn(); }, ms);
}

function home() {
  const feedback = note();
  const workspace = button('Start full workspace', async () => {
    workspace.disabled = true;
    feedback.textContent = '';
    try {
      await request('/api/ops/workspace', { method: 'POST', body: {} });
      location.href = '/ops';
    } catch (error) {
      feedback.textContent = displayError(error);
      workspace.disabled = false;
    }
  }, true);
  const reason = select(['CUSTOMER_NOT_REACHABLE', 'ADDRESS_ISSUE', 'COD_NOT_READY', 'CUSTOMER_REFUSED', 'FUTURE_DELIVERY_REQUESTED']);
  const language = select(['en', 'hinglish', 'hi', 'ta']);
  reason.setAttribute('aria-label', 'Delivery issue');
  language.setAttribute('aria-label', 'Language');
  const demo = button('Start demo', async () => {
    demo.disabled = true;
    feedback.textContent = '';
    try {
      const reasons = [reason.value, ...['CUSTOMER_NOT_REACHABLE', 'ADDRESS_ISSUE', 'COD_NOT_READY', 'CUSTOMER_REFUSED', 'FUTURE_DELIVERY_REQUESTED'].filter(value => value !== reason.value)].slice(0, 3);
      const shipments = [];
      for (const issue of reasons) {
        try {
          const result = await request('/api/demo/start', { method: 'POST', body: { reason: issue, language: language.value } });
          shipments.push({ path: result.path, reason: issue, language: language.value });
          sessionStorage.setItem('demoShipments', JSON.stringify(shipments));
        } catch (error) {
          if (!shipments.length) throw error;
          break;
        }
      }
      location.href = shipments[0].path;
    } catch (error) {
      feedback.textContent = displayError(error);
      demo.disabled = false;
    }
  }, true);
  screen('NDR Rescue', el('main', { class: 'frame stack' },
    el('section', { class: 'hero' },
      el('h1', {}, 'Get failed deliveries moving again.'),
      el('p', {}, 'Choose a delivery issue and language to explore a small queue of synthetic shipments.'),
      el('div', { class: 'row' }, label('Delivery issue', reason), label('Language', language)),
      el('div', { class: 'row' }, workspace, demo, link('Run full operations locally', '/setup')), feedback),
    el('section', { class: 'panel stack' },
      el('h2', {}, 'Full judging workspace'),
      el('p', {}, 'Start an independent TMS sandbox workspace to explore the full operations queue, filters, metrics, brand settings, conversations, and write-backs. Shipments load progressively. Each workspace expires after eight hours.')),
    el('section', { class: 'panel stack' }, el('h2', {}, 'How to try the demo'),
      el('ol', { class: 'walkthrough' },
        el('li', {}, 'Choose a delivery issue and language, then select Start demo.'),
        el('li', {}, 'Open customer chat in the next screen. Send a request and confirm the proposed outcome.'),
        el('li', {}, 'Return to the demo operations tab to see the conversation and shipment timeline. Try Take over to reply as an operator.')))));
}

function setup() {
  const code = value => el('pre', { class: 'setup-code' }, el('code', {}, value));
  screen('Local setup', el('main', { class: 'frame stack' },
    el('section', { class: 'panel stack' },
      el('h1', {}, 'Run the full operations console'),
      el('p', {}, 'Run your own instance with your own TMS sandbox and password. This gives you the complete queue, filters, metrics, brand settings, and operator controls.'),
      el('p', {}, 'You need Node.js 24, Git, and a terminal. Run the following commands on your computer.'),
      el('h2', {}, '1. Get the project'),
      code('git clone https://github.com/AdityaB1007/dellivery-ndr-rescue.git\ncd dellivery-ndr-rescue\nnpm install\ncp .env.example .env'),
      el('h2', {}, '2. Create your sandbox tenant'),
      el('p', {}, 'Create a tenant using the TMS sandbox. Copy the returned API key into your local .env file.'),
      code('node -e "fetch(\'https://d2fx6o52qv8n2b.cloudfront.net/v1/sandbox/tenants\',{method:\'POST\',headers:{\'Content-Type\':\'application/json\'},body:JSON.stringify({name:\'Judge sandbox\'})}).then(r=>r.json()).then(console.log)"'),
      el('p', {}, 'Keep the returned API key private. You can also create a tenant through the TMS documentation page.'),
      el('h2', {}, '3. Configure .env'),
      el('p', {}, 'Set TMS_API_KEY to your sandbox key. Set APP_SECRET to a random value of at least 32 characters and choose your own OPS_PASSWORD. Leave DATABASE_URL empty to use local SQLite.'),
      el('p', {}, 'Optional: set GROQ_API_KEY to enable the model fallback.'),
      el('h2', {}, '4. Start the app'),
      code('npm run local'),
      el('p', {}, 'Keep the terminal running. Then open the local console and sign in with any operator name and your chosen OPS_PASSWORD.'),
      el('div', { class: 'row' },
        el('a', { href: 'http://127.0.0.1:3000/ops', class: 'button primary', target: '_blank', rel: 'noopener noreferrer' }, 'Open local operations'),
        el('a', { href: 'https://github.com/AdityaB1007/dellivery-ndr-rescue#run-the-local-instance', class: 'button', target: '_blank', rel: 'noopener noreferrer' }, 'View setup in README'))),
    link('Back to demo', '/')));
}

async function demoOps(id) {
  const token = location.hash.slice(1);
  const banner = el('div', { class: 'row spread' });
  const messages = el('div', { class: 'chat-body', role: 'log', 'aria-label': 'Shipment messages' });
  const timeline = el('ul', { class: 'timeline' });
  const controls = el('div', { class: 'stack' });
  const feedback = note();
  const suggestions = el('p', { class: 'muted' });
  const queue = el('div', { class: 'queue-list' });
  let shipments = [];
  try {
    const stored = JSON.parse(sessionStorage.getItem('demoShipments') ?? '[]');
    if (Array.isArray(stored)) shipments = stored.filter(item => typeof item.path === 'string' && /^\/demo\/[A-Za-z0-9_-]+#[A-Za-z0-9_-]+$/.test(item.path)).slice(0, 3);
  } catch {
    shipments = [];
  }
  if (!shipments.some(item => item.path === `/demo/${id}#${token}`)) {
    shipments = [{ path: `/demo/${id}#${token}` }];
  }
  async function refreshQueue() {
    const entries = await Promise.all(shipments.map(async item => {
      const [path, share] = item.path.split('#');
      const conversationId = path.split('/').at(-1);
      try {
        const data = await request(`/api/demo/conversations/${conversationId}`, { token: share });
        return link(`${getWord(data.reason)} · ${getWord(data.language)} · ${getWord(data.status)}`, item.path, 'queue-item');
      } catch {
        return link('Shipment unavailable', item.path, 'queue-item');
      }
    }));
    queue.replaceChildren(...entries);
  }
  const examples = {
    CUSTOMER_NOT_REACHABLE: 'Try asking for tomorrow morning, then confirm the proposed slot.',
    ADDRESS_ISSUE: 'Try correcting the house or street, landmark, city, and six-digit pincode, then confirm.',
    COD_NOT_READY: 'Try asking to pay online, then confirm the change.',
    CUSTOMER_REFUSED: 'Try asking for a return, then confirm.',
    FUTURE_DELIVERY_REQUESTED: 'Try choosing a new day and time, then confirm.'
  };
  let lastState;
  async function command(name, body = {}) {
    try {
      await request(`/api/demo/conversations/${id}/${name}`, { method: 'POST', body, token });
      feedback.textContent = '';
      await refresh();
    } catch (error) {
      feedback.textContent = displayError(error);
    }
  }
  function renderControls(data) {
    if (['closed', 'resolved', 'opted_out'].includes(data.status)) {
      controls.replaceChildren();
      return;
    }
    if (!data.owner) {
      controls.replaceChildren(button('Take over', () => void command('claim'), true));
      return;
    }
    const reply = el('textarea', { placeholder: 'Write a reply', 'aria-label': 'Operator reply', maxlength: 1300 });
    const send = button('Send reply', async () => {
      if (!reply.value.trim()) return;
      await command('reply', { text: reply.value });
      reply.value = '';
    }, true);
    const action = select(data.allowedActions, 'Select an action', drawFields);
    const fields = el('div', { class: 'field-grid' });
    const apply = el('button', { type: 'submit' }, 'Apply confirmed outcome');
    function drawFields() {
      const field = (name, caption, type = 'text') => label(caption, el('input', { name, type, required: true }));
      const slots = select(['morning', 'afternoon', 'evening']);
      slots.name = 'slot';
      const reasons = select(['customer_refused', 'not_ordered']);
      reasons.name = 'reason';
      fields.replaceChildren(...(action.value === 'reattempt' ? [field('date', 'Delivery date (IST)', 'date'), label('Time slot', slots)]
        : action.value === 'address_update' ? [field('line1', 'House or street'), field('landmark', 'Landmark'), field('city', 'City'), field('pincode', 'Pincode')]
        : action.value === 'rto' ? [label('Return reason', reasons)] : []));
      apply.disabled = !action.value;
    }
    drawFields();
    const actionForm = el('form', { class: 'stack', onsubmit: async event => {
      event.preventDefault();
      await command('action', { action: action.value, body: Object.fromEntries(new FormData(event.currentTarget)) });
    } }, action, fields, apply);
    controls.replaceChildren(reply, el('div', { class: 'row' }, send, button('Release', () => void command('release'))),
      el('details', {}, el('summary', {}, 'Write a confirmed outcome'), actionForm));
  }
  async function refresh() {
    try {
      const data = await request(`/api/demo/conversations/${id}`, { token });
      suggestions.textContent = examples[data.reason] ?? '';
      const chatLink = `/chat/${id}#${token}`;
      banner.replaceChildren(el('div', {}, el('h2', {}, 'Synthetic shipment'), el('small', {}, getWord(data.reason))),
        el('div', { class: 'row' }, badge(data.status), el('a', { href: chatLink, class: 'button', target: '_blank', rel: 'noopener noreferrer' }, 'Open customer chat')));
      renderMessages(messages, data.messages);
      timeline.replaceChildren(...data.timeline.map(item => el('li', {}, time(item.at), ' · ', item.type.replaceAll('_', ' '),
        item.action ? ` · ${getWord(item.action)}` : '')));
      const state = JSON.stringify([data.status, data.owner, data.allowedActions]);
      if (state !== lastState) {
        lastState = state;
        renderControls(data);
      }
    } catch (error) {
      feedback.textContent = displayError(error);
    }
  }
  screen('Demo operations', el('main', { class: 'frame stack' },
    el('section', { class: 'panel stack' }, el('h2', {}, 'Explore the pilot'),
      el('p', {}, 'This demo contains synthetic shipments. Try different delivery issues and languages, open a customer chat, and use the operations controls to take over or review the timeline.'),
      el('p', {}, 'I kept full ops access in the local instance so each reviewer can use their own credentials and sandbox. This avoids publishing a shared password or exposing the pilot queue and its TMS controls on a public link.'),
      el('p', {}, 'To explore the full queue, filters, metrics, and brand settings with your own TMS sandbox, ',
        el('a', { href: 'https://github.com/AdityaB1007/dellivery-ndr-rescue#run-the-local-instance', target: '_blank', rel: 'noopener noreferrer' }, 'run the local instance'), '.'),
      el('h3', {}, 'Demo shipments'), queue),
    el('section', { class: 'panel stack' }, el('h2', {}, 'Try the conversation'),
      el('p', {}, 'Open customer chat below. After you send and confirm a request, return to this tab to see the conversation and shipment timeline.'),
      suggestions,
      el('p', { class: 'muted' }, 'To reply as an operator, select Take over, send a reply, then select Release to resume the agent.')),
    link('Try another scenario', '/'),
    el('section', { class: 'panel stack' }, banner, messages, controls, feedback,
      el('details', { open: true }, el('summary', {}, 'Shipment timeline'), timeline))));
  await refresh();
  await refreshQueue();
  every(4000, refresh);
  every(15000, refreshQueue);
}

async function chat(segment) {
  const id = segment;
  const token = location.hash.slice(1);
  let retry;
  let loading = false;
  const status = el('div', {});
  const heading = el('h2', {}, 'Delivery support');
  const transcript = el('div', { class: 'chat-body', role: 'log', 'aria-label': 'Conversation', 'aria-live': 'polite' });
  const input = el('input', { placeholder: 'Type a message', 'aria-label': 'Your message', maxlength: 1300, required: true, autocomplete: 'off' });
  const send = el('button', { class: 'primary', type: 'submit' }, 'Send');
  const feedback = note();
  const supportNotice = el('p', { class: 'muted', role: 'status' });
  const form = el('form', { class: 'composer stack', onsubmit: async event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || loading) return;
    if (input.dataset.closed === 'true' && !/^stop\b/i.test(text)) {
      feedback.textContent = 'This conversation has closed. You can still send STOP.';
      return;
    }
    loading = true;
    send.disabled = true;
    feedback.textContent = '';
    retry = retry?.text === text ? retry : { text, request_id: crypto.randomUUID() };
    try {
      await request(`/api/chat/${id}/messages`, { method: 'POST', body: retry, token });
      retry = undefined;
      input.value = '';
    } catch (error) {
      feedback.textContent = displayError(error);
    } finally {
      loading = false;
      await refresh();
      input.focus();
    }
  } }, supportNotice, el('div', { class: 'row' }, input, send), feedback);
  async function refresh() {
    try {
      const data = await request(`/api/chat/${id}`, { token });
      heading.textContent = data.brand + ' delivery';
      status.replaceChildren(badge(data.status));
      supportNotice.textContent = data.status === 'human'
        ? 'A delivery support agent is handling this conversation. Your messages will appear in their queue.'
        : data.status === 'handoff'
          ? 'Your conversation is waiting for the delivery support desk. Your messages will appear in their queue.'
          : '';
      renderMessages(transcript, data.messages);
      input.dataset.closed = String(['closed', 'resolved'].includes(data.status));
      input.placeholder = input.dataset.closed === 'true' ? 'Send STOP to opt out' : 'Type a message';
      input.disabled = data.status === 'opted_out';
      send.disabled = loading || input.disabled;
    } catch (error) {
      feedback.textContent = displayError(error);
      send.disabled = true;
    }
  }
  screen('Customer chat', el('main', { class: 'chat-wrap' }, el('section', { class: 'chat' },
    el('div', { class: 'row spread chat-head' }, heading, status), transcript, form)));
  await refresh();
  every(4000, refresh);
}

function login(error) {
  const feedback = note();
  if (error) feedback.textContent = displayError(error);
  const actor = el('input', { autocomplete: 'username', maxlength: 48, required: true });
  const password = el('input', { type: 'password', autocomplete: 'current-password', required: true });
  const submit = el('button', { type: 'submit', class: 'primary' }, 'Sign in');
  screen('Operations', el('main', { class: 'frame' }, el('section', { class: 'login panel stack' },
    el('h1', {}, 'Ops sign-in'),
    ...(['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) ? [
      el('p', {}, 'New to the workflow? ', el('a', { href: 'https://dellivery-ndr-rescue-sage.vercel.app/', target: '_blank', rel: 'noopener noreferrer' }, 'Try the guided live demo'), ' first, then return here to explore your own queue.'),
      el('p', { class: 'muted' }, 'Sign in with any operator name and the OPS_PASSWORD configured for this instance.')
    ] : []),
    el('form', { class: 'stack', onsubmit: async event => {
      event.preventDefault();
      submit.disabled = true;
      try {
        await request('/api/ops/login', { method: 'POST', body: { operator: actor.value, password: password.value } });
        location.reload();
      } catch (err) {
        feedback.textContent = displayError(err);
      } finally { submit.disabled = false; }
    } }, label('Operator name', actor), label('Password', password), submit, feedback))));
}

async function ops() {
  let active, operator, page = 1, generation = 0;
  let queueLoading = false;
  const metrics = el('div', { class: 'metrics' });
  const statsNote = el('p', { class: 'metrics-note' });
  const onFilter = () => { page = 1; void refreshQueue(); };
  const status = select(['open', 'human', 'handoff', 'resolved', 'closed', 'opted_out'], 'All statuses', onFilter);
  const reason = select(Object.keys(words).filter(key => /^[A-Z_]+$/.test(key)), 'All reasons', onFilter);
  const language = select(['en', 'hinglish', 'hi', 'ta'], 'All languages', onFilter);
  const brand = select([], 'All brands', onFilter);
  const from = el('input', { type: 'date', onchange: onFilter });
  const until = el('input', { type: 'date', onchange: onFilter });
  const queue = el('div', { class: 'queue-list' });
  const detail = el('div', { class: 'panel panel-empty muted' }, 'Select a conversation to review.');
  const failure = note();
  const workspaceInfo = el('p', { class: 'muted', role: 'status' });
  const count = el('span', { class: 'muted' });
  const previous = button('Previous', () => { if (page > 1) { page--; void refreshQueue(); } });
  const next = button('Next', () => { page++; void refreshQueue(); });
  let detailRefresh;
  function renderMetrics(m) {
    const cards = [
      ['Chats created', number(m.contacted)], ['Opened', number(m.opened)], ['Responded', number(m.responded)],
      ['Resolved', number(m.resolved)], ['Median resolution', m.medianMinutes === null ? '—' : number(m.medianMinutes) + ' min'],
      ['Provisional rescue', percent(m.provisionalRate)], ['Verified rescue', percent(m.verifiedRate)],
      ['Cost per rescue', m.actualRupeesPerRescue === null ? '—' : '₹' + number(m.actualRupeesPerRescue)]
    ];
    metrics.replaceChildren(...cards.map(([key, value]) => el('div', { class: 'metric' }, el('small', {}, key), el('strong', {}, value))));
    statsNote.textContent = `${m.outreachWithin30} openers within 30 min · ${m.eligible} eligible NDR events · RTO among known outcomes ${percent(m.rtoRate)} (${m.rtoCount}/${m.finalStatusCount}) · Final outcomes ${m.finalStatusCount}/${m.shipmentCount} · RTO range with unknown outcomes ${percent(m.rtoLowerBound)}–${percent(m.rtoUpperBound)} · Re-attempt success ${percent(m.reattemptSuccess)} · Cost basis: ${m.costBasis} · Estimated ₹/rescue: ${number(m.estimatedRupeesPerRescue)}`;
  }
  async function refreshQueue() {
    if (queueLoading) return;
    queueLoading = true;
    try {
      const params = new URLSearchParams({ status: status.value, reason: reason.value, language: language.value, brand: brand.value, page: String(page) });
      if (from.value) params.set('from', `${from.value}T00:00:00+05:30`);
      if (until.value) params.set('to', `${until.value}T00:00:00+05:30`);
      const data = await request('/api/ops/queue?' + params);
      operator = data.operator;
      workspaceInfo.textContent = data.workspace
        ? data.workspace.status === 'ready'
          ? `Independent judging workspace · ${data.workspace.imported} NDRs loaded.`
          : `Independent judging workspace · ${data.workspace.imported} NDRs loaded. ${data.workspace.error ? 'TMS temporarily unavailable; import will retry.' : 'Import continues in the background.'}`
        : '';
      const selection = brand.value;
      const options = [''].concat(data.brands);
      if ([...brand.options].map(x => x.value).join('\n') !== options.join('\n')) {
        brand.replaceChildren(el('option', { value: '' }, 'All brands'), ...data.brands.map(value => el('option', { value }, value)));
        brand.value = selection;
      }
      renderMetrics(data.metrics);
      previous.disabled = page <= 1;
      next.disabled = page * 30 >= data.total;
      count.textContent = `${data.total} conversations · Page ${page}`;
      const rows = data.rows.map(row => el('button', { type: 'button', class: 'queue-item', 'aria-current': row.id === active, onclick: () => void openDetail(row.id) },
        el('span', {}, row.brand, el('small', {}, `${getWord(row.reason)} · ${getWord(row.language)}`)), badge(row.status)));
      queue.replaceChildren(...(rows.length ? rows : [el('p', { class: 'muted' }, 'No conversations match these filters.')]));
      const pollError = data.health.pollError;
      failure.textContent = data.workspace ? '' : data.health.worker && Date.now() - data.health.worker.at < 90_000
        ? (pollError && pollError.at > (data.health.poll?.at ?? 0)
          ? `TMS poll interrupted (${pollError.code.replaceAll('_', ' ')}). The worker will retry from page ${data.health.pollCursor?.page ?? 1}.`
          : '')
        : 'Worker heartbeat is unavailable or stale.';
      if (data.health.modelError && Date.now() - data.health.modelError.at < 3600_000) failure.textContent += ' Recent language model error: ' + data.health.modelError.code.replaceAll('_', ' ') + '.';
      if (data.health.overdueWrites) failure.textContent += ` Pending write retries: ${data.health.overdueWrites}.`;
      if (data.health.overdueDeliveryChecks) failure.textContent += ` Shipments waiting for a delivery-status check: ${data.health.overdueDeliveryChecks}.`;
    } catch (error) {
      if (error.status === 401) login();
      else failure.textContent = displayError(error);
    } finally { queueLoading = false; }
  }
  async function openDetail(id) {
    active = id;
    const current = ++generation;
    const banner = el('div', { class: 'row spread' });
    const messages = el('div', { class: 'chat-body', role: 'log', 'aria-label': 'Shipment messages' });
    const timeline = el('ul', { class: 'timeline' });
    const controls = el('div', { class: 'stack' });
    const info = note();
    detail.classList.remove('panel-empty', 'muted');
    detail.classList.add('stack');
    detail.replaceChildren(banner, messages, controls, info, el('details', {}, el('summary', {}, 'Shipment timeline'), timeline));
    let previousState;
    async function command(name, body = {}) {
      try {
        await request(`/api/ops/conversations/${id}/${name}`, { method: 'POST', body });
        info.textContent = '';
        await refresh();
        await refreshQueue();
        return true;
      } catch (error) {
        info.textContent = displayError(error);
        return false;
      }
    }
    function renderControls(data) {
      if (['closed', 'resolved', 'opted_out'].includes(data.status)) {
        controls.replaceChildren();
        return;
      }
      if (data.owner !== operator) {
        controls.replaceChildren(data.owner ? el('small', {}, 'With ', data.owner) : button('Take over', () => void command('claim'), true));
        return;
      }
      const reply = el('textarea', { placeholder: 'Write a reply', 'aria-label': 'Operator reply', maxlength: 1300 });
      const send = button('Send reply', async () => {
        if (!reply.value.trim() || send.disabled) return;
        send.disabled = true;
        try { if (await command('reply', { text: reply.value })) reply.value = ''; }
        finally { send.disabled = false; }
      }, true);
      const action = select(data.allowedActions, 'Select an action', drawFields);
      const fields = el('div', { class: 'field-grid' });
      const apply = el('button', { type: 'submit' }, 'Apply confirmed outcome');
      function drawFields() {
        const field = (name, caption, type = 'text') => label(caption, el('input', { name, type, required: true }));
        const slots = select(['morning', 'afternoon', 'evening']);
        slots.name = 'slot';
        const reasons = select(['customer_refused', 'not_ordered']);
        reasons.name = 'reason';
        fields.replaceChildren(...(action.value === 'reattempt' ? [field('date', 'Delivery date (IST)', 'date'), label('Time slot', slots)]
          : action.value === 'address_update' ? [field('line1', 'House or street'), field('landmark', 'Landmark'), field('city', 'City'), field('pincode', 'Pincode')]
          : action.value === 'rto' ? [label('Return reason', reasons)] : []));
        apply.disabled = !action.value;
      }
      drawFields();
      const actionForm = el('form', { class: 'stack', onsubmit: async event => {
        event.preventDefault();
        apply.disabled = true;
        try { await command('action', { action: action.value, body: Object.fromEntries(new FormData(event.currentTarget)) }); }
        finally { apply.disabled = !action.value; }
      } }, action, fields, apply);
      controls.replaceChildren(reply, el('div', { class: 'row' }, send, button('Release', () => void command('release'))),
        el('details', {}, el('summary', {}, 'Write a confirmed outcome'), actionForm));
    }
    async function refresh() {
      try {
        const data = await request(`/api/ops/conversations/${id}`);
        if (generation !== current) return;
        const shipmentLink = `/chat/${data.id}#${data.share}`;
        banner.replaceChildren(el('div', {}, el('h2', {}, data.awb), el('small', {}, `${data.brand} · ${getWord(data.reason)}`)),
          el('div', { class: 'row' }, badge(data.status), link('Open chat', shipmentLink)));
        renderMessages(messages, data.messages);
        timeline.replaceChildren(...data.timeline.map(item => el('li', {}, time(item.at), ' · ', item.type.replaceAll('_', ' '),
          item.action ? ` · ${getWord(item.action)}` : '')));
        const state = JSON.stringify([data.status, data.owner, data.allowedActions]);
        if (previousState !== state) {
          previousState = state;
          renderControls(data);
        }
      } catch (error) {
        info.textContent = displayError(error);
      }
    }
    detailRefresh = refresh;
    await refresh();
    await refreshQueue();
  }
  const brandName = el('input', { required: true, maxlength: 80 });
  const brandInfo = note();
  const tone = select(['standard', 'warm']);
  const languageInputs = ['en', 'hinglish', 'hi', 'ta'].map(value => el('input', { type: 'checkbox', value, checked: true }));
  const actionInputs = ['reattempt', 'address_update', 'prepaid', 'rto'].map(value => el('input', { type: 'checkbox', value, checked: true }));
  const fieldset = (name, inputs) => el('fieldset', {}, el('legend', {}, name),
    el('div', { class: 'row' }, inputs.map(input => el('label', { class: 'row' }, input, getWord(input.value)))));
  const config = el('form', { class: 'stack', onsubmit: async event => {
    event.preventDefault();
    try {
      await request('/api/ops/brands', { method: 'PUT', body: { brand: brandName.value, config: {
        tone: tone.value, languages: languageInputs.filter(x => x.checked).map(x => x.value), actions: actionInputs.filter(x => x.checked).map(x => x.value)
      } } });
      brandInfo.textContent = 'Brand configuration saved.';
      brandInfo.className = 'ok';
      await detailRefresh?.();
    } catch (error) { brandInfo.textContent = displayError(error); brandInfo.className = 'error'; }
  } }, label('Brand name as shown in the queue', brandName), label('Tone', tone), fieldset('Languages', languageInputs), fieldset('Allowed actions', actionInputs),
  el('div', { class: 'row' }, button('Load configuration', async () => {
    try {
      const data = await request('/api/ops/brands?' + new URLSearchParams({ brand: brandName.value }));
      tone.value = data.tone;
      for (const input of languageInputs) input.checked = data.languages.includes(input.value);
      for (const input of actionInputs) input.checked = data.actions.includes(input.value);
      brandInfo.textContent = '';
    } catch (error) { brandInfo.textContent = displayError(error); }
  }), el('button', { class: 'primary', type: 'submit' }, 'Save brand settings')), brandInfo);
  screen('Operations', el('main', { class: 'frame stack' },
    el('div', { class: 'row spread' }, el('div', { class: 'stack' }, el('h1', {}, 'Delivery operations')),
      button('Sign out', async () => { await request('/api/ops/logout', { method: 'POST', body: {} }); location.reload(); })),
    el('section', { class: 'panel' }, el('details', {}, el('summary', {}, 'How to use the operations console'),
      el('ol', { class: 'walkthrough' },
        el('li', {}, 'Select a shipment in the conversation queue to review its messages and timeline.'),
        el('li', {}, 'Open its customer chat to try a conversation. Return here to see updates.'),
        el('li', {}, 'Select Take over to reply or record a confirmed outcome. Select Release to return the conversation to the agent.'),
        el('li', {}, 'Use the filters, metrics, and brand configuration to explore the wider queue.')))),
    workspaceInfo, metrics, statsNote, failure,
    el('div', { class: 'ops-grid' },
      el('section', { class: 'panel stack' }, el('h2', {}, 'Conversation queue'), el('div', { class: 'filters' }, status, brand, reason, language),
        el('div', { class: 'row' }, label('From (IST)', from), label('Before (IST)', until)), queue, el('div', { class: 'row spread' }, count, el('div', { class: 'row' }, previous, next))),
      detail),
    el('section', { class: 'panel' }, el('details', {}, el('summary', {}, 'Brand configuration'), config))));
  await refreshQueue();
  every(15000, refreshQueue);
  every(4500, () => detailRefresh?.());
}

if (location.pathname === '/ops') void ops();
else if (location.pathname === '/setup') setup();
else if (location.pathname.startsWith('/demo/')) void demoOps(location.pathname.split('/')[2] ?? '');
else if (location.pathname.startsWith('/chat/')) void chat(location.pathname.split('/')[2] ?? '');
else void home();
