                                import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { io } from 'socket.io-client';

const requestTimeout = 5000;
const apiPath = '/api/gateway/v1';
const runPrefix = `[jobber-chat-load ${randomUUID().slice(0, 8)}]`;
const sockets = [];
const metrics = {
  'Typing received': { times: [], failures: 0 },
  'Stop typing received': { times: [], failures: 0 }
};
const receivedMessages = new Set();
let duplicates = 0;
let disconnects = 0;

function count(value, label, minimum) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < minimum) {
    throw new Error(`${label} must be an integer of at least ${minimum}.`);
  }
  return number;
}

function origin(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Supply an HTTP or HTTPS origin without credentials.');
  }
  if (url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Supply the origin only, without an API path, query, or fragment.');
  }
  return url.origin;
}

function testAccounts() {
  let accounts;
  try {
    accounts = JSON.parse(process.env.JOBBER_CHAT_ACCOUNTS ?? '[]');
  } catch {
    throw new Error('JOBBER_CHAT_ACCOUNTS must contain a JSON array of test credentials.');
  }
  if (!Array.isArray(accounts) || accounts.length < 2 || accounts.length % 2 !== 0 || accounts.some(
    (account) => typeof account?.username !== 'string' || !account.username.trim() || typeof account.password !== 'string' || !account.password
  )) {
    throw new Error('Provide two existing test accounts per pair, each with username and password, in JOBBER_CHAT_ACCOUNTS.');
  }
  return accounts;
}

async function request(api, path, { cookie, body } = {}) {
  const headers = { Accept: 'application/json' };
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${api}${apiPath}${path}`, {
    method: body ? 'POST' : 'GET',
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(requestTimeout),
    redirect: 'error'
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`${path} returned HTTP ${response.status}.`);
  }
  return { data: await response.json(), headers: response.headers };
}

async function signIn(api, account) {
  const { data, headers } = await request(api, '/auth/signin', { body: { username: account.username, password: account.password } });
  const cookies = headers.getSetCookie().map((header) => header.split(';', 1)[0]);
  if (!cookies.some((cookie) => cookie.startsWith('session=')) || !cookies.some((cookie) => cookie.startsWith('session.sig='))) {
    throw new Error('Sign-in did not return a signed session. For the SSH tunnel, use the Vite API proxy on port 3000.');
  }
  if (!data.user?.username) throw new Error('Sign-in returned no username.');
  return { username: data.user.username, profilePicture: data.user.profilePicture, cookie: cookies.join('; ') };
}

async function existingChat(api, first, second, sendMessages) {
  const inbox = await Promise.all([first, second].map(async (account) => {
    const path = `/message/conversations/${encodeURIComponent(account.username)}`;
    return (await request(api, path, { cookie: account.cookie })).data.conversations ?? [];
  }));
  const participantsMatch = (message) => (
    (message.senderUsername === first.username && message.receiverUsername === second.username) ||
    (message.senderUsername === second.username && message.receiverUsername === first.username)
  );
  const conversation = inbox[0].find((message) => participantsMatch(message) && inbox[1].some(
    (other) => other.conversationId === message.conversationId && participantsMatch(other)
  ));
  if (!conversation?.conversationId) {
    throw new Error(`Send one normal text message between ${first.username} and ${second.username} before running the test.`);
  }
  if (!sendMessages) return conversation;
  if (!conversation.buyerId || !conversation.sellerId) {
    throw new Error('The conversation needs a buyer ID and seller ID to send test messages.');
  }
  for (const account of [first, second]) {
    account.profilePicture ||= conversation.senderUsername === account.username ? conversation.senderPicture : conversation.receiverPicture;
    if (!account.profilePicture) throw new Error(`Missing profile picture for ${account.username}.`);
  }
  return conversation;
}

async function connectSocket(url, account, trackMessages) {
  const socket = io(url, {
    transports: ['websocket'],
    forceNew: true,
    autoConnect: false,
    reconnection: false,
    timeout: requestTimeout,
    extraHeaders: { Cookie: account.cookie }
  });
  sockets.push(socket);
  socket.on('disconnect', () => { disconnects += 1; });

  if (trackMessages) {
    socket.on('message received', (message) => {
      if (message?.receiverUsername !== account.username || !message.body?.startsWith(runPrefix)) return;
      if (receivedMessages.has(message.body)) duplicates += 1;
      receivedMessages.add(message.body);
    });
  }

  await new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', (error) => reject(new Error(`Could not connect the Socket.IO client for ${account.username}: ${error.message}`)));
    socket.connect();
  });
  socket.emit('register user', account.username);
  return socket;
}

async function measureEvent(socket, event, matches, action) {
  const started = performance.now();
  let listener;
  let timeout;
  const received = new Promise((resolve) => {
    listener = (payload) => {
      if (matches(payload)) resolve({ payload, ms: performance.now() - started });
    };
    socket.on(event, listener);
    timeout = setTimeout(() => resolve(null), requestTimeout);
  });

  try {
    return await Promise.all([received, Promise.resolve().then(action)]);
  } finally {
    clearTimeout(timeout);
    socket.off(event, listener);
  }
}

function record(name, latency) {
  const metric = metrics[name];
  if (Number.isFinite(latency)) metric.times.push(latency);
  else metric.failures += 1;
}

async function runChatRound(api, conversation, sender, receiver, senderSocket, receiverSocket, sendMessages) {
  const { conversationId, buyerId, sellerId, gigId } = conversation;
  const typing = { conversationId, username: sender.username, receiverUsername: receiver.username };
  const matchesTyping = (event) => event?.conversationId === conversationId && event.username === sender.username && event.receiverUsername === receiver.username;
  senderSocket.emit('join conversation', conversationId);

  try {
    const [started] = await measureEvent(receiverSocket, 'typing', matchesTyping, () => senderSocket.emit('typing', typing));
    record('Typing received', started?.ms);
    await sleep(500);
    const [stopped] = await measureEvent(receiverSocket, 'stop typing', matchesTyping, () => senderSocket.emit('stop typing', typing));
    record('Stop typing received', stopped?.ms);

    if (!sendMessages) return;

    const body = `${runPrefix} ${randomUUID().slice(0, 8)}`;
    const matchesMessage = (message) => message?.conversationId === conversationId && message.body === body &&
      message.senderUsername === sender.username && message.receiverUsername === receiver.username;
    const [received, savedId] = await measureEvent(receiverSocket, 'message received', matchesMessage, async () => {
      const startedAt = performance.now();
      try {
        const { data } = await request(api, '/message', {
          cookie: sender.cookie,
          body: {
            conversationId, buyerId, sellerId, gigId, body,
            hasConversationId: true, hasOffer: false, isRead: false,
            senderUsername: sender.username, senderPicture: sender.profilePicture,
            receiverUsername: receiver.username, receiverPicture: receiver.profilePicture
          }
        });
        if (!data.messageData?._id) throw new Error('Response is missing the saved message ID.');
        record('Message POST', performance.now() - startedAt);
        return String(data.messageData._id);
      } catch (error) {
        record('Message POST');
        console.error(`Message POST failed: ${error.message}`);
        return null;
      }
    });
    record('Message received', received?.ms);
    if (received && savedId && String(received.payload._id) !== savedId) {
      throw new Error('The received Socket.IO message ID did not match the saved message ID.');
    }
  } finally {
    senderSocket.emit('leave conversation', conversationId);
  }
}

function printResults(sendMessages) {
  console.table(Object.entries(metrics).map(([operation, { times, failures }]) => {
    const sorted = [...times].sort((a, b) => a - b);
    const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1];
    return { operation, success: times.length, failures, 'p95 (ms)': p95?.toFixed(1) ?? '—' };
  }));
  if (sendMessages) console.log(`Duplicate messages: ${duplicates}`);
  console.log(`Unexpected socket disconnects: ${disconnects}`);
}

async function main() {
  const { values } = parseArgs({ options: {
    help: { type: 'boolean' },
    api: { type: 'string', default: 'http://localhost:3000' },
    socket: { type: 'string', default: 'http://127.0.0.1:4000' },
    rounds: { type: 'string', default: '3' },
    idle: { type: 'string', default: '0' },
    'send-messages': { type: 'boolean', default: false }
  } });
  if (values.help) {
    console.log('Usage: node jobber-chat-load.mjs [--rounds 3] [--idle 0] [--api URL] [--socket URL] [--send-messages]');
    console.log('Set JOBBER_CHAT_ACCOUNTS to a JSON array of {"username":"…","password":"…"} entries. Every consecutive pair needs an existing test conversation.');
    console.log('Defaults: Vite API proxy on localhost:3000, Socket.IO on 127.0.0.1:4000. Tests typing and stop typing without saving messages.');
    console.log('Use --send-messages with test accounts when you want each round to save one tagged text message per pair.');
    return;
  }

  const api = origin(values.api);
  const socketUrl = origin(values.socket);
  const rounds = count(values.rounds, '--rounds', 1);
  const idle = count(values.idle, '--idle', 0);
  const sendMessages = values['send-messages'];
  if (sendMessages) {
    metrics['Message POST'] = { times: [], failures: 0 };
    metrics['Message received'] = { times: [], failures: 0 };
  }
  const accounts = [];
  for (const credentials of testAccounts()) accounts.push(await signIn(api, credentials));
  if (new Set(accounts.map((account) => account.username.toLowerCase())).size !== accounts.length) {
    throw new Error('Each active test account must be distinct. Use --idle for additional tabs.');
  }

  const pairs = [];
  for (let i = 0; i < accounts.length; i += 2) {
    const members = accounts.slice(i, i + 2);
    const conversation = await existingChat(api, ...members, sendMessages);
    const clients = await Promise.all(members.map((member) => connectSocket(socketUrl, member, sendMessages)));
    pairs.push({ members, conversation, clients });
  }
  await Promise.all(Array.from({ length: idle }, (_, i) => connectSocket(socketUrl, accounts[i % accounts.length], false)));
  await sleep(500);

  console.log(`${runPrefix} ${pairs.length} active pair(s), ${idle} idle tab(s), ${rounds} round(s).`);
  console.log(sendMessages ? 'Message delivery mode. Test messages are saved to the selected conversations.' : 'Typing-only mode. No test messages are saved.');
  try {
    for (let round = 0; round < rounds; round += 1) {
      const sender = round % 2;
      const receiver = 1 - sender;
      await Promise.all(pairs.map(({ members, conversation, clients }) => runChatRound(
        api, conversation, members[sender], members[receiver], clients[sender], clients[receiver], sendMessages
      )));
      if (duplicates || disconnects || Object.values(metrics).some((metric) => metric.failures)) {
        throw new Error(`Stopping after a delivery problem in round ${round + 1}.`);
      }
      if (round + 1 < rounds) await sleep(10000 + Math.random() * 10000);
    }
    await sleep(500);
    if (duplicates || disconnects) throw new Error('Detected duplicate delivery or a socket disconnect.');
  } finally {
    printResults(sendMessages);
  }
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  for (const socket of sockets) socket.disconnect();
}
