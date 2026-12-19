import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { 
  Users, 
  Plus, 
  PhoneCall, 
  CheckCircle, 
  Clock, 
  Settings, 
  Download, 
  AlertCircle, 
  FileSpreadsheet, 
  RotateCcw, 
  Calendar, 
  Lock, 
  ChevronDown, 
  ChevronUp, 
  Trash2, 
  UserCheck, 
  UserPlus, 
  ShieldCheck, 
  Activity, 
  PhoneForwarded, 
  XCircle, 
  Wifi, 
  LogOut, 
  Palette, 
  Phone, 
  QrCode, 
  Copy, 
  Check, 
  Search, 
  RefreshCw,
  UserX,
  MessageCircle,
  MousePointerClick,
  FileText,
  Save,
  Building2,
  Upload,
  Edit2
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, onSnapshot } from 'firebase/firestore';

const DEFAULT_CHANNEL_ID = 'ansari-medical-hall-queue-2026';
const TODAY_KEY = new Date().toISOString().split('T')[0];

const DEFAULT_TEAM_MEMBERS = [
  { id: 'STAFF-01', name: 'লাদেন', role: 'রিসেপশনিস্ট', pin: '1111', color: 'bg-emerald-600', isAdmin: false },
  { id: 'STAFF-02', name: 'সুজন', role: 'রিসেপশনিস্ট', pin: '2222', color: 'bg-blue-600', isAdmin: false },
  { id: 'ADMIN-01', name: 'প্রধান অ্যাডমিন', role: 'অ্যাডমিনিস্ট্রেটর', pin: 'Admin123', color: 'bg-rose-700', isAdmin: true }
];

const DEFAULT_WHATSAPP_TEMPLATE = `🏥 *আনছারী মেডিকেল হল*
ডাঃ মোঃ উবায়দুল হক

আপনার সিরিয়াল সফলভাবে নিশ্চিত হয়েছে!
----------------------------------
👤 নাম: {patientName}
🔢 টোকেন নম্বর: #{serialNumber} ({category})
📅 তারিখ: {dateLabel} ({appointmentDate})
⏰ {estCall}
----------------------------------
অনুগ্রহ করে নির্ধারিত সময়ে উপস্থিত থাকুন। ধন্যবাদ!`;

const AGE_PRESETS = [
  { label: '৬m', years: 0, months: 6 },
  { label: '১y', years: 1, months: 0 },
  { label: '২y', years: 2, months: 0 },
  { label: '৩y', years: 3, months: 0 },
  { label: '৫y', years: 5, months: 0 },
  { label: '৭y', years: 7, months: 0 },
  { label: '১০y', years: 10, months: 0 },
  { label: '১৫y', years: 15, months: 0 },
  { label: '২০y', years: 20, months: 0 },
  { label: '২৫y', years: 25, months: 0 },
  { label: '৩০y', years: 30, months: 0 },
  { label: '৪০y', years: 40, months: 0 },
  { label: '৫০y', years: 50, months: 0 },
  { label: '৬০y', years: 60, months: 0 }
];

const TRANSLATIONS = {
  bn: {
    appTitle: 'নতুন সিরিয়াল',
    clinicName: 'আনছারী মেডিকেল হল',
    doctorTitle: 'ডাঃ মোঃ উবায়দুল হক',
    navRegister: 'নতুন সিরিয়াল',
    navQueue: 'লাইভ সিরিয়াল তালিকা',
    navReports: 'দৈনিক রিপোর্ট',
    navTeam: 'টিম ও ক্লাউড সিঙ্ক',
    navPatientId: 'Patient ID',
    navSettings: 'সেটিংস',
    ageDays: 'বয়স - দিন',
    patientName: 'রোগীর নাম *',
    namePlaceholder: 'যেমন: মোঃ সাকিব আহমেদ / রহিমা খাতুন',
    ageYears: 'বয়স - বছর *',
    ageMonths: 'বয়স - মাস',
    addBtn: 'সিরিয়াল নিশ্চিত করুন',
    quickPresets: 'দ্রুত বয়স নির্বাচন',
    callNextBtn: 'রোগী ডাকুন',
    completedBtn: 'সম্পন্ন',
    callBtn: 'ডাকুন'
  }
};

const THEMES = [
  { id: 'White', name: 'White' }
];

function toBengaliDigits(num) {
  if (num === null || num === undefined) return '';
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(num).replace(/[0-9]/g, w => bnDigits[parseInt(w, 10)]);
}

function calculateAgeFromDob(dobString) {
  if (!dobString) return null;
  const birthDate = new Date(dobString);
  if (isNaN(birthDate.getTime())) return null;
  const today = new Date();
  let years = today.getFullYear() - birthDate.getFullYear();
  let months = today.getMonth() - birthDate.getMonth();
  let days = today.getDate() - birthDate.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthDays = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
    days += prevMonthDays;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return {
    years: Math.max(0, years),
    months: Math.max(0, months),
    days: Math.max(0, days)
  };
}

function parseBengaliDigits(str) {
  if (!str) return '';
  const bnMap = { '০': 0, '১': 1, '২': 2, '৩': 3, '৪': 4, '৫': 5, '৬': 6, '৭': 7, '৮': 8, '৯': 9 };
  return String(str).replace(/[০-৯]/g, d => bnMap[d]);
}

function normalizeBangladeshPhone(rawInput) {
  if (!rawInput) return null;
  const englishDigits = parseBengaliDigits(rawInput).replace(/[^0-9]/g, '');
  if (/^01[3-9]\d{8}$/.test(englishDigits)) {
    return '88' + englishDigits;
  }
  if (/^8801[3-9]\d{8}$/.test(englishDigits)) {
    return englishDigits;
  }
  if (/^1[3-9]\d{8}$/.test(englishDigits)) {
    return '880' + englishDigits;
  }
  return null;
}

async function safeCopyToClipboard(textToCopy) {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(textToCopy);
      return true;
    }
  } catch {}
  try {
    const textArea = document.createElement('textarea');
    textArea.value = textToCopy;
    textArea.style.position = 'fixed';
    textArea.style.top = '-9999px';
    textArea.style.left = '-9999px';
    textArea.setAttribute('readonly', '');
    document.body.appendChild(textArea);
    textArea.select();
    const successful = document.execCommand('copy');
    document.body.removeChild(textArea);
    if (successful) return true;
  } catch (err) {
    console.warn('Fallback copy error:', err);
  }
  return false;
}

const appId = typeof __app_id !== 'undefined' ? __app_id : 'ansari-clinic-serial-app';
let db = null;
let auth = null;

try {
  if (typeof __firebase_config !== 'undefined' && __firebase_config) {
    const firebaseConfig = typeof __firebase_config === 'string' ? JSON.parse(__firebase_config) : __firebase_config;
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    auth = getAuth(app);
  }
} catch (err) {
  console.warn('Cloud initialization notice:', err);
}

const MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081'
];

function normalizeRoomKey(raw) {
  const cleaned = String(raw || DEFAULT_CHANNEL_ID)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  return cleaned || DEFAULT_CHANNEL_ID;
}

function encodeMqttLength(len) {
  const out = [];
  do {
    let digit = len % 128;
    len = Math.floor(len / 128);
    if (len > 0) digit |= 0x80;
    out.push(digit);
  } while (len > 0);
  return out;
}

function encodeMqttString(str) {
  const bytes = new TextEncoder().encode(str);
  return [(bytes.length >> 8) & 0xff, bytes.length & 0xff, ...bytes];
}

function createNativeMqttConnection({ brokerUrl, clientId, topics, onConnect, onDisconnect, onMessage }) {
  let ws = null;
  let pingTimer = null;
  let reconnectTimer = null;
  let isClosedIntentionally = false;
  let isConnected = false;
  let incomingBuffer = new Uint8Array(0);

  const sendRaw = (uint8) => {
    try {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(uint8);
        return true;
      }
    } catch {}
    return false;
  };

  const connect = () => {
    if (isClosedIntentionally || typeof WebSocket === 'undefined') return;
    try {
      ws = new WebSocket(brokerUrl, ['mqtt']);
      ws.binaryType = 'arraybuffer';
    } catch {
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      if (isClosedIntentionally) return;
      incomingBuffer = new Uint8Array(0);
      const cidBytes = encodeMqttString(clientId);
      const varHeader = [0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, 0x04, 0x02, 0x00, 0x3c];
      const body = [...varHeader, ...cidBytes];
      sendRaw(new Uint8Array([0x10, ...encodeMqttLength(body.length), ...body]));
    };

    ws.onmessage = (ev) => {
      if (isClosedIntentionally || !ev.data) return;
      try {
        const chunk = new Uint8Array(ev.data);
        const combined = new Uint8Array(incomingBuffer.length + chunk.length);
        combined.set(incomingBuffer, 0);
        combined.set(chunk, incomingBuffer.length);
        incomingBuffer = combined;

        let pos = 0;
        while (pos < incomingBuffer.length) {
          const packetStart = pos;
          const headerByte = incomingBuffer[pos++];
          const packetType = headerByte >> 4;

          let multiplier = 1;
          let remLen = 0;
          let encodedByte = 0;

          do {
            if (pos >= incomingBuffer.length) {
              incomingBuffer = incomingBuffer.subarray(packetStart);
              return;
            }
            encodedByte = incomingBuffer[pos++];
            remLen += (encodedByte & 127) * multiplier;
            multiplier *= 128;
            if (multiplier > 128 * 128 * 128) {
              incomingBuffer = new Uint8Array(0);
              return;
            }
          } while ((encodedByte & 128) !== 0);

          const packetEnd = pos + remLen;
          if (packetEnd > incomingBuffer.length) {
            incomingBuffer = incomingBuffer.subarray(packetStart);
            return;
          }

          if (packetType === 2) {
            isConnected = true;
            const subPayload = [];
            topics.forEach((t) => {
              subPayload.push(...encodeMqttString(t), 0x00);
            });
            const subBody = [0x00, 0x01, ...subPayload];
            sendRaw(new Uint8Array([0x82, ...encodeMqttLength(subBody.length), ...subBody]));

            if (pingTimer) clearInterval(pingTimer);
            pingTimer = setInterval(() => {
              sendRaw(new Uint8Array([0xc0, 0x00]));
            }, 20000);

            if (onConnect) onConnect();
          } else if (packetType === 3) {
            const qos = (headerByte >> 1) & 0x03;
            const topicLen = (incomingBuffer[pos] << 8) | incomingBuffer[pos + 1];
            const topicStart = pos + 2;
            const msgTopic = new TextDecoder().decode(incomingBuffer.subarray(topicStart, topicStart + topicLen));
            let payloadPos = topicStart + topicLen;
            if (qos > 0) {
              const packetId = (incomingBuffer[payloadPos] << 8) | incomingBuffer[payloadPos + 1];
              payloadPos += 2;
              sendRaw(new Uint8Array([0x40, 0x02, (packetId >> 8) & 0xff, packetId & 0xff]));
            }
            const payloadStr = new TextDecoder().decode(incomingBuffer.subarray(payloadPos, packetEnd));
            if (onMessage) onMessage(msgTopic, payloadStr);
          }

          pos = packetEnd;
        }

        incomingBuffer = incomingBuffer.subarray(pos);
      } catch (err) {
        console.warn('MQTT parser notice:', err);
      }
    };

    const handleCloseOrError = () => {
      if (isConnected) {
        isConnected = false;
        if (onDisconnect) onDisconnect();
      }
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      incomingBuffer = new Uint8Array(0);
      if (!isClosedIntentionally) {
        scheduleReconnect();
      }
    };

    ws.onclose = handleCloseOrError;
    ws.onerror = handleCloseOrError;
  };

  const scheduleReconnect = () => {
    if (isClosedIntentionally) return;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => {
      connect();
    }, 3500);
  };

  connect();

  return {
    get connected() {
      return isConnected && ws && ws.readyState === WebSocket.OPEN;
    },
    publish(topic, messageStr) {
      if (!isConnected || !ws || ws.readyState !== WebSocket.OPEN) return false;
      try {
        const topicBytes = encodeMqttString(topic);
        const msgBytes = new TextEncoder().encode(messageStr);
        const bodyLen = topicBytes.length + msgBytes.length;
        const header = 0x30;
        const lenBytes = encodeMqttLength(bodyLen);
        const packet = new Uint8Array(1 + lenBytes.length + bodyLen);
        packet[0] = header;
        packet.set(lenBytes, 1);
        packet.set(topicBytes, 1 + lenBytes.length);
        packet.set(msgBytes, 1 + lenBytes.length + topicBytes.length);
        return sendRaw(packet);
      } catch {
        return false;
      }
    },
    close() {
      isClosedIntentionally = true;
      isConnected = false;
      if (pingTimer) clearInterval(pingTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      incomingBuffer = new Uint8Array(0);
      try {
        if (ws) ws.close();
      } catch {}
    }
  };
}

const MQTT_CHUNK_SIZE = 1200;

function publishWithChunking(clients, topic, jsonString, senderId) {
  if (!jsonString) return;
  if (jsonString.length <= MQTT_CHUNK_SIZE) {
    clients.forEach((c) => {
      try {
        if (c && c.connected) c.publish(topic, jsonString);
      } catch {}
    });
    return;
  }

  const totalChunks = Math.ceil(jsonString.length / MQTT_CHUNK_SIZE);
  const msgId = `${senderId || 'dev'}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

  for (let i = 0; i < totalChunks; i++) {
    const chunkData = jsonString.slice(i * MQTT_CHUNK_SIZE, (i + 1) * MQTT_CHUNK_SIZE);
    const envelope = JSON.stringify({
      _c: true,
      id: msgId,
      i,
      n: totalChunks,
      d: chunkData,
      s: senderId
    });

    setTimeout(() => {
      clients.forEach((c) => {
        try {
          if (c && c.connected) c.publish(topic, envelope);
        } catch {}
      });
    }, i * 15);
  }
}

function createChunkAssembler(onCompletePayload) {
  const pendingMap = new Map();

  const cleanerTimer = setInterval(() => {
    const now = Date.now();
    for (const [id, item] of pendingMap.entries()) {
      if (item.expiresAt < now) pendingMap.delete(id);
    }
  }, 12000);

  return {
    process(rawText) {
      if (!rawText || typeof rawText !== 'string') return;
      if (!rawText.includes('"_c":true') && !rawText.includes('"_c": true')) {
        try {
          const parsed = JSON.parse(rawText);
          onCompletePayload(parsed);
        } catch {}
        return;
      }

      try {
        const env = JSON.parse(rawText);
        if (!env || !env._c || !env.id) return;
        const { id, i, n, d } = env;

        let entry = pendingMap.get(id);
        if (!entry) {
          entry = {
            total: n,
            receivedCount: 0,
            chunks: new Array(n),
            expiresAt: Date.now() + 30000
          };
          pendingMap.set(id, entry);
        }

        if (entry.chunks[i] === undefined) {
          entry.chunks[i] = d;
          entry.receivedCount++;
        }

        if (entry.receivedCount === entry.total) {
          pendingMap.delete(id);
          const fullStr = entry.chunks.join('');
          const fullObj = JSON.parse(fullStr);
          onCompletePayload(fullObj);
        }
      } catch (err) {
        console.warn('Chunk assemble error:', err);
      }
    },
    destroy() {
      clearInterval(cleanerTimer);
      pendingMap.clear();
    }
  };
}

export default function App() {
  const t = TRANSLATIONS.bn;

  const [activeTheme, setActiveTheme] = useState(() => {
    try {
      if (typeof window !== 'undefined') {
        const saved = localStorage.getItem('amh_active_theme');
        if (saved && THEMES.some(th => th.id === saved)) {
          return saved;
        }
      }
    } catch {}
    return 'White';
  });

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && activeTheme) {
        localStorage.setItem('amh_active_theme', activeTheme);
      }
    } catch {}
  }, [activeTheme]);

  const [teamMembers, setTeamMembers] = useState(DEFAULT_TEAM_MEMBERS);
  const [isAuthenticated, setIsAuthenticated] = useState(true);
  const [currentUser, setCurrentUser] = useState(() => DEFAULT_TEAM_MEMBERS.find(m => m.isAdmin) || DEFAULT_TEAM_MEMBERS[0]);

  const [loginUserId, setLoginUserId] = useState(() => (DEFAULT_TEAM_MEMBERS.find(m => m.isAdmin) || DEFAULT_TEAM_MEMBERS[0]).id);
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [activeTab, setActiveTab] = useState('register');
  const [isHeaderMinimized, setIsHeaderMinimized] = useState(() => {
    try {
      if (typeof window !== 'undefined') {
        return localStorage.getItem('amh_header_minimized') === 'true';
      }
    } catch {}
    return false;
  });

  const toggleHeaderMinimize = useCallback(() => {
    setIsHeaderMinimized((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('amh_header_minimized', String(next));
      } catch {}
      return next;
    });
  }, []);

  const [cloudUser, setCloudUser] = useState(null);
  const [syncChannelId, setSyncChannelId] = useState(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const fromUrl = urlParams.get('room');
      if (fromUrl) return normalizeRoomKey(fromUrl);
      const savedRoom = localStorage.getItem('amh_active_room_key');
      if (savedRoom) return normalizeRoomKey(savedRoom);
      return DEFAULT_CHANNEL_ID;
    } catch {
      return DEFAULT_CHANNEL_ID;
    }
  });

  const [roomInputDraft, setRoomInputDraft] = useState(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const fromUrl = urlParams.get('room');
      if (fromUrl) return normalizeRoomKey(fromUrl);
      const savedRoom = localStorage.getItem('amh_active_room_key');
      if (savedRoom) return normalizeRoomKey(savedRoom);
      return DEFAULT_CHANNEL_ID;
    } catch {
      return DEFAULT_CHANNEL_ID;
    }
  });

  const [syncStatus, setSyncStatus] = useState('connecting');
  const [connectedBrokersCount, setConnectedBrokersCount] = useState(0);
  const [lastSyncedAtText, setLastSyncedAtText] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [syncToast, setSyncToast] = useState('');
  const [showQrModal, setShowQrModal] = useState(false);

  const [deletedDates, setDeletedDates] = useState(() => {
    try {
      const room = normalizeRoomKey(new URLSearchParams(window.location.search).get('room') || localStorage.getItem('amh_active_room_key') || DEFAULT_CHANNEL_ID);
      const cached = localStorage.getItem(`amh_deleted_dates_${room}`);
      return cached ? JSON.parse(cached) : {};
    } catch {
      return {};
    }
  });

  const [whatsappTemplate, setWhatsappTemplate] = useState(DEFAULT_WHATSAPP_TEMPLATE);
  const [tempDraftInput, setTempDraftInput] = useState(DEFAULT_WHATSAPP_TEMPLATE);
  const [draftSaveSuccess, setDraftSaveSuccess] = useState(false);

  const [clinicNameState, setClinicNameState] = useState(t.clinicName);
  const [doctorTitleState, setDoctorTitleState] = useState(t.doctorTitle);
  const [tempClinicName, setTempClinicName] = useState(t.clinicName);
  const [tempDoctorTitle, setTempDoctorTitle] = useState(t.doctorTitle);
  const [clinicSaveSuccess, setClinicSaveSuccess] = useState(false);

  const [selectAndAskMode, setSelectAndAskMode] = useState(false);
  const [hoveredElementInfo, setHoveredElementInfo] = useState(null);
  const [hoverHighlightRect, setHoverHighlightRect] = useState(null);
  const [selectedElementInfo, setSelectedElementInfo] = useState(null);
  const [selectedElementsList, setSelectedElementsList] = useState([]);
  const [isCtrlMultiMode, setIsCtrlMultiMode] = useState(false);
  const [askPromptInput, setAskPromptInput] = useState('');
  const [presetCategoryFilter, setPresetCategoryFilter] = useState('all');
  const [presetSearchTerm, setPresetSearchTerm] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [headerAskMenuOpen, setHeaderAskMenuOpen] = useState(false);
  const [promptHistory, setPromptHistory] = useState(() => {
    try {
      const saved = localStorage.getItem('amh_select_ask_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const PRESET_CATEGORIES = [
    { id: 'all', label: 'সবগুলো (১০০)' },
    { id: '🚨 অতি জরুরি', label: '🚨 অতি জরুরি (২০)' },
    { id: '🎨 ডিজাইন ও রঙ', label: '🎨 ডিজাইন ও রঙ (২০)' },
    { id: '📱 মোবাইল লেআউট', label: '📱 মোবাইল লেআউট (১৫)' },
    { id: '🔤 ফন্ট ও লেখা', label: '🔤 ফন্ট ও লেখা (১৫)' },
    { id: '⚡ বাটন ও ক্লিক', label: '⚡ বাটন ও ক্লিক (১৫)' },
    { id: '🛠️ ফর্ম ও টুলস', label: '🛠️ ফর্ম ও টুলস (১৫)' }
  ];

  const SELECT_ASK_PRESETS = [
    { id: 1, label: '🗑️ এই উপাদানটি মুছে ফেলুন', prompt: 'এই উপাদানটি ড্যাশবোর্ড থেকে সম্পূর্ণ রিমুভ বা মুছে ফেলুন।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 2, label: '📱 মোবাইল ভিউতে ১ লাইনে রাখুন', prompt: 'মোবাইল ভিউতে এই অংশটি যেন ভেঙে না গিয়ে সুন্দরভাবে এক লাইনে কমপ্যাক্ট থাকে তা নিশ্চিত করুন।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 3, label: '🔤 বাংলা ফন্ট বড় ও স্পষ্ট', prompt: 'এই লেখার সাইজ আরও একটু বড় ও স্পষ্ট করুন যাতে মোবাইল ও ডেস্কটপে সুন্দরভাবে পড়া যায়।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 4, label: '📱 মোবাইলে নিচে নামিয়ে সাজান', prompt: 'মোবাইল স্ক্রিনে এই উপাদানটিকে ওপরের উপাদানের নিচে নামিয়ে সুন্দরভাবে সারিবদ্ধ করুন।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 5, label: '🎨 রঙ ও ডিজাইন প্রিমিয়াম করুন', prompt: 'এই অংশের ব্যাকগ্রাউন্ড কালার, প্যাডিং এবং শ্যাডো আরও প্রিমিয়াম ও আকর্ষণীয় করুন।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 6, label: '👁️ শুধু আইকন রাখুন (টেক্সট মুছুন)', prompt: 'এই বাটনের টেক্সটটি মুছে শুধুমাত্র পরিষ্কার আইকন প্রদর্শন করুন এবং টুলটিপ রাখুন।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 7, label: '➕ নতুন অ্যাকশন বাটন যোগ', prompt: 'এখানে একটি নতুন দরকারি অ্যাকশন বাটন যুক্ত করুন এবং প্রয়োজনীয় স্টেট হ্যান্ডলার দিন।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 8, label: '↔️ পাশাপাশি সারিবদ্ধ করুন', prompt: 'নির্বাচিত উপাদানগুলোকে পাশাপাশি সমান দূরত্বে ও একই লাইনে এলাইন করুন।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 9, label: '↕️ উপরে-নিচে স্ট্যাক করুন', prompt: 'উপাদানগুলোকে উল্লম্বভাবে (Vertical Stack) একটির নিচে আরেকটি সুন্দরভাবে সাজান।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 10, label: '⚪ সাদা ব্যাকগ্রাউন্ড ও কালো ফন্ট', prompt: 'এই অংশের ব্যাকগ্রাউন্ড সাদা এবং ফন্টের কালার গাঢ় কালো (Text Slate 950) করুন।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 11, label: '⚫ ডার্ক মোড ব্যাকগ্রাউন্ড দিন', prompt: 'এই উপাদানটিতে ডার্ক ব্যাকগ্রাউন্ড ও উজ্জ্বল টেক্সট কালার দিয়ে প্রিমিয়াম কনট্রাস্ট দিন।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 12, label: '📐 প্যাডিং ও ভেতরের স্পেসিং বাড়ান', prompt: 'এই উপাদানের চারপাশে প্যাডিং ও ভেতরের স্পেসিং আরও একটু বাড়িয়ে পরিচ্ছন্ন করুন।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 13, label: '📏 প্যাডিং ও মার্জিন কমান', prompt: 'এই উপাদানের বাড়তি প্যাডিং ও মার্জিন কমিয়ে আরও কমপ্যাক্ট ও স্লিম করুন।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 14, label: '💻 শুধু কম্পিউটারে দেখান (মোবাইলে হাইড)', prompt: 'এই উপাদানটি শুধুমাত্র কম্পিউটার বা বড় স্ক্রিনে দেখান, মোবাইলে লুকিয়ে রাখুন।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 15, label: '📱 শুধু মোবাইলে দেখান (ডেস্কটপে হাইড)', prompt: 'এই উপাদানটি শুধুমাত্র মোবাইল স্ক্রিনে দৃশ্যমান রাখুন, ডেস্কটপে হাইড করুন।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 16, label: '⚠️ নিশ্চিতকরণ (Confirm) ডায়ালগ', prompt: 'এই বাটনে চাপ দিলে সরাসরি ডিলিট না হয়ে আগে একটি কনফার্মেশন নোটিশ যেন চায়।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 17, label: '✅ সফলতার টোস্ট নোটিফিকেশন', prompt: 'এই অ্যাকশনটি সম্পন্ন হলে স্ক্রিনে একটি সুন্দর সবুজ টোস্ট কনফার্মেশন মেসেজ দেখান।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 18, label: '📋 এক ক্লিকে কপি করার বাটন', prompt: 'এখানে একটি দ্রুত কপি বাটন যোগ করুন যা ক্লিক করলে সাথে সাথে তথ্য ক্লিপবোর্ডে কপি হবে।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 19, label: '🔍 সার্চ বা ফিল্টারিং সুবিধা', prompt: 'এই তালিকায় নাম, ফোন বা আইডি দিয়ে দ্রুত ফিল্টার বা সার্চ করার ব্যবস্থা রাখুন।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 20, label: '📊 সংখ্যা বা কাউন্টার ব্যাজ দিন', prompt: 'এখানে মোট সংখ্যা বা পরিসংখ্যান দেখানোর জন্য একটি আকর্ষণীয় ছোট কাউন্ট ব্যাজ যোগ করুন।', priority: 'urgent', category: '🚨 অতি জরুরি' },
    { id: 21, label: '✨ প্রিমিয়াম ৩ডি গ্লাস মরফিজম', prompt: 'এই কার্ডে ৩ডি গ্লাস মরফিজম ইফেক্ট, ফ্রস্টেড ব্যাকগ্রাউন্ড ব্লার ও গ্লোয়িং বর্ডার দিন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 22, label: '🟢 হালকা সবুজ ব্যাকগ্রাউন্ড দিন', prompt: 'এই অংশের ব্যাকগ্রাউন্ড হালকা সবুজ (Soft Emerald) ও বর্ডার আরও পরিচ্ছন্ন করুন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 23, label: '🔵 হালকা নীল ব্যাকগ্রাউন্ড দিন', prompt: 'এই অংশের ব্যাকগ্রাউন্ড হালকা নীল (Soft Cyan/Blue) ও কনট্রাস্ট উন্নত করুন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 24, label: '🟣 হালকা বেগুনী ব্যাকগ্রাউন্ড দিন', prompt: 'এই অংশের ব্যাকগ্রাউন্ড হালকা বেগুনী (Soft Purple) ও মার্জিত লুক দিন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 25, label: '🟡 হালকা অ্যাম্বার/হলুদ ব্যাকগ্রাউন্ড', prompt: 'এই অংশে হালকা অ্যাম্বার/হলুদ সতর্কতামূলক ব্যাকগ্রাউন্ড ও সফট বর্ডার দিন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 26, label: '🔴 হালকা লাল/রোজ ব্যাকগ্রাউন্ড', prompt: 'এই অংশে হালকা লাল/গোলাপী ব্যাকগ্রাউন্ড ও লাল বর্ডার দিয়ে অ্যালার্ট লুক দিন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 27, label: '🌈 গ্রেডিয়েন্ট ব্যাকগ্রাউন্ড যোগ', prompt: 'এই উপাদানে একটি আকর্ষণীয় ও মসৃণ দুই বা তিন রঙের গ্রেডিয়েন্ট ব্যাকগ্রাউন্ড দিন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 28, label: '🌟 সফট শ্যাডো ইফেক্ট (Shadow-LG)', prompt: 'এই কার্ডটির নিচে একটি সফট শ্যাডো (Shadow-LG) যোগ করে ভাসমান অনুভূতি দিন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 29, label: '🔘 গোল বৃত্তাকার কোণা (Rounded-Full)', prompt: 'এই উপাদানটির কোণাগুলো পুরোপুরি গোল বৃত্তাকার (Rounded-Full) ক্যাপসুল লুক দিন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 30, label: '✨ মসৃণ আধুনিক কোণা (Rounded-2XL)', prompt: 'এই কার্ড বা বাটনের কোণাগুলো আরও মসৃণ ও আধুনিক রাউন্ডেড (Rounded-2XL) করুন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 31, label: '🔲 সূক্ষ্ম গ্লাস বর্ডার (Border-White/20)', prompt: 'উপাদানটির চারপাশে একটি সূক্ষ্ম ফ্রস্টেড গ্লাস বর্ডার লাইন যুক্ত করুন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 32, label: '💫 গ্লোয়িং বর্ডার রিং (Ring-2)', prompt: 'নির্বাচিত উপাদানটির চারপাশে একটি নজরকাড়া গ্লোয়িং রিং আউটলাইন দিন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 33, label: '🌫️ ব্যাকড্রপ ব্লার (Backdrop-Blur-XL)', prompt: 'পেছনের কনটেন্ট ব্লার করে একটি আধুনিক ফ্রস্টেড গ্লাস ইফেক্ট তৈরি করুন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 34, label: '🌓 ডার্ক ও লাইট থিম ব্যালেন্স', prompt: 'ডার্ক এবং লাইট উভয় থিমেই যেন উপাদানটির কনট্রাস্ট নিখুঁত ও সুন্দর থাকে তা নিশ্চিত করুন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 35, label: '💎 লাক্সারি গোল্ডেন অ্যাকসেন্ট', prompt: 'এই অংশে হালকা গোল্ডেন/অ্যাম্বার অ্যাকসেন্ট দিয়ে প্রিমিয়াম ভিআইপি টাচ দিন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 36, label: '🧊 কুল আইস ব্লু থিম ফিনিশ', prompt: 'আইসি সায়ান ও ব্লু কালার টোনে উপাদানটির থিম ফিনিশিং দিন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 37, label: '🌿 ফ্রেশ মিন্ট গ্রিন থিম ফিনিশ', prompt: 'রিফ্রেশিং মিন্ট গ্রিন ও এমারেল্ড কালার দিয়ে ক্লিনিক্যাল ও স্বাস্থ্যকর লুক দিন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 38, label: '🌑 পিচ ব্ল্যাক ওনিডার্ক ফিনিশ', prompt: 'গভীর কালো (Neutral-950) ও মিনিমালিস্টিক ডার্ক ফিনিশ প্রদান করুন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 39, label: '🕊️ প্রিমিয়াম অফ-হোয়াইট ক্লিন ফিনিশ', prompt: 'চোখের আরামদায়ক সফট অফ-হোয়াইট ব্যাকগ্রাউন্ড ও পরিষ্কার বিভাজন লাইন দিন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 40, label: '🎨 ট্রান্সপারেন্ট ব্যাকগ্রাউন্ড (Bg-Transparent)', prompt: 'ব্যাকগ্রাউন্ড সম্পূর্ণ ট্রান্সপারেন্ট রেখে শুধুমাত্র বর্ডার ও আইকন প্রদর্শন করুন।', priority: 'high', category: '🎨 ডিজাইন ও রঙ' },
    { id: 41, label: '📱 মোবাইলে পুরো স্ক্রিন জুড়ে (W-Full)', prompt: 'মোবাইল স্ক্রিনে উপাদানটির প্রস্থ বাড়িয়ে পুরো স্ক্রিন (Width 100%) ফিলাপ করুন।', priority: 'high', category: '📱 মোবাইল লেআউট' },
    { id: 42, label: '📱 মোবাইলে লেখার ফন্ট সাইজ ছোট করুন', prompt: 'মোবাইল ভিউতে লেখা যেন কেটে না যায় সেজন্য ফন্ট সাইজ সামঞ্জস্যপূর্ণ ছোট করুন।', priority: 'high', category: '📱 মোবাইল লেআউট' },
    { id: 43, label: '🎯 মোবাইলে উপাদানের কন্টেন্ট সেন্টারে আনুন', prompt: 'ছোট স্ক্রিন ও মোবাইলে এই উপাদানটির সমস্ত লেখা ও আইকন ঠিক মাঝে (Center) বসান।', priority: 'high', category: '📱 মোবাইল লেআউট' },
    { id: 44, label: '↔️ মোবাইলে অনুভূমিক স্ক্রোল (Overflow-X)', prompt: 'মোবাইল স্ক্রিনে টেবিল বা বাটনগুলো না ভেঙে যেন ডানে-বামে সহজে স্ক্রোল করা যায়।', priority: 'high', category: '📱 মোবাইল লেআউট' },
    { id: 45, label: '📱 মোবাইলে গ্রিড কলাম ১টি করুন', prompt: 'মোবাইল স্ক্রিনে গ্রিড কলাম ২টি বা ৩টির বদলে ১টি কলামে সুন্দরভাবে দেখান।', priority: 'high', category: '📱 মোবাইল লেআউট' },
    { id: 46, label: '💻 ডেস্কটপে গ্রিড কলাম ৩টি/৪টি করুন', prompt: 'ডেস্কটপ ভিউতে প্রশস্ত স্ক্রিনের পূর্ণ ব্যবহারের জন্য ৩টি বা ৪টি কলামে বিন্যস্ত করুন।', priority: 'high', category: '📱 মোবাইল লেআউট' },
    { id: 47, label: '📐 অটো-ফিট রেসপন্সিভ গ্রিড', prompt: 'যেকোনো স্ক্রিন সাইজের সাথে স্বয়ংক্রিয়ভাবে খাপ খাইয়ে নিতে রেসপন্সিভ অটো-গ্রিড দিন।', priority: 'high', category: '📱 মোবাইল লেআউট' },
    { id: 48, label: '📏 উপাদানের সর্বোচ্চ প্রস্থ সীমিত করুন (Max-W)', prompt: 'বড় স্ক্রিনে উপাদানটি অতিরিক্ত ছড়িয়ে না পড়ে সেজন্য একটি সুন্দর Max-Width নির্ধারণ করুন।', priority: 'high', category: '📱 মোবাইল লেআউট' },
    { id: 49, label: '🪟 উপাদানের উচ্চতা ফিক্সড ও স্ক্রোলেবল করুন', prompt: 'উপাদানটির উচ্চতা নির্দিষ্ট সীমার মধ্যে রেখে ভেতরে স্ক্রোলবার (Overflow-Y-Auto) দিন।', priority: 'high', category: '📱 মোবাইল লেআউট' },
    { id: 50, label: '🧱 উপাদানগুলোর মাঝে সমান ফাঁকা রাখুন (Gap-3)', prompt: 'উপাদানগুলোর পারস্পরিক দূরত্ব সামঞ্জস্যপূর্ণ করতে মাঝে সুনির্দিষ্ট গ্যাপ (Gap) দিন।', priority: 'high', category: '📱 মোবাইল লেআউট' },
    { id: 51, label: '⚓ হেডার বা বারকে স্টিকি (Sticky Top) করুন', prompt: 'পৃষ্ঠা স্ক্রোল করলেও যেন এই হেডার বা বারটি স্ক্রিনের ওপরে আটকে থাকে।', priority: 'high', category: '📱 মোবাইল লেআউট' },
    { id: 52, label: '📌 ফিক্সড বটম মোবাইল বার', prompt: 'মোবাইলে সহজে এক হাতে ব্যবহারের জন্য প্রয়োজনীয় বাটন নিচে ফিক্সড রাখুন।', priority: 'high', category: '📱 মোবাইল লেআউট' },
    { id: 53, label: '🔄 ফ্লেক্স র‍্যাপ (Flex-Wrap) সক্রিয় করুন', prompt: 'জায়গা না থাকলে উপাদানগুলো জোর করে সংকুচিত না হয়ে স্বয়ংক্রিয়ভাবে পরবর্তী লাইনে নামুক।', priority: 'high', category: '📱 মোবাইল লেআউট' },
    { id: 54, label: '⚖️ ফ্লেক্স উপাদানগুলোর গ্রোথ ব্যালেন্স (Flex-1)', prompt: 'সারির সবগুলো উপাদান যেন তাদের কন্টেন্ট অনুযায়ী সমান জায়গা ভাগ করে নেয়।', priority: 'high', category: '📱 মোবাইল লেআউট' },
    { id: 55, label: '🗂️ কার্ডের সেকশনগুলোকে দাগ দিয়ে ভাগ করুন', prompt: 'কার্ডের বিভিন্ন তথ্যের মাঝে একটি নরম সূক্ষ্ম বিভাজন দাগ (Border Divider) দিন।', priority: 'high', category: '📱 মোবাইল লেআউট' },
    { id: 56, label: '🔤 ফন্ট এক্সট্রা বোল্ড (Font-Black)', prompt: 'লেখার গুরুত্ব বোঝাতে ফন্টের ঘনত্ব বাড়িয়ে আল্ট্রা বোল্ড বা ব্ল্যাক (Font-Black) করুন।', priority: 'medium', category: '🔤 ফন্ট ও লেখা' },
    { id: 57, label: '🔤 ফন্ট মিডিয়াম সেমিবোল্ড (Font-Semibold)', prompt: 'লেখার অতিরিক্ত ভারী ভাব কমিয়ে মার্জিত সেমিবোল্ড (Font-Semibold) ফন্ট দিন।', priority: 'medium', category: '🔤 ফন্ট ও লেখা' },
    { id: 58, label: '🔤 টেক্সট কালার উজ্জ্বল সাদা (Text-White)', prompt: 'ডার্ক ব্যাকগ্রাউন্ডে টেক্সটের রঙ সম্পূর্ণ উজ্জ্বল খাঁটি সাদা (Text-White) করুন।', priority: 'medium', category: '🔤 ফন্ট ও লেখা' },
    { id: 59, label: '🔤 টেক্সট কালার সফট গ্রে (Text-Slate-400)', prompt: 'গৌণ তথ্যের জন্য টেক্সট কালার হালকা ও আরামদায়ক সফট গ্রে (Text-Slate-400) করুন।', priority: 'medium', category: '🔤 ফন্ট ও লেখা' },
    { id: 60, label: '🔤 টেক্সট কালার উজ্জ্বল পান্না সবুজ (Text-Emerald)', prompt: 'সাফল্য বা সক্রিয় অবস্থা বোঝাতে লেখার রঙ উজ্জ্বল পান্না সবুজ (Text-Emerald) করুন।', priority: 'medium', category: '🔤 ফন্ট ও লেখা' },
    { id: 61, label: '🔤 টেক্সট কালার উজ্জ্বল আকাশী নীল (Text-Cyan)', prompt: 'তথ্য বা নোটিশের লেখার রঙ আকর্ষণীয় আকাশী নীল (Text-Cyan/Blue) করুন।', priority: 'medium', category: '🔤 ফন্ট ও লেখা' },
    { id: 62, label: '🔤 টেক্সট কালার সতর্কতামূলক অ্যাম্বার (Text-Amber)', prompt: 'গুরুত্বপূর্ণ সতর্কতা বা পেন্ডিং অবস্থা বোঝাতে টেক্সট অ্যাম্বার/হলুদ করুন।', priority: 'medium', category: '🔤 ফন্ট ও লেখা' },
    { id: 63, label: '🔤 টেক্সট কালার সতর্কতা লাল (Text-Rose)', prompt: 'জরুরি সতর্কতা বা ত্রুটি বোঝাতে টেক্সটের রঙ স্পষ্ট লাল (Text-Rose) করুন।', priority: 'medium', category: '🔤 ফন্ট ও লেখা' },
    { id: 64, label: '🔤 সংখ্যাগুলো মনোস্পেস ফন্টে দেখান (Font-Mono)', prompt: 'সিরিয়াল নম্বর, আইডি ও কোডগুলো যেন নিখুঁত সারিবদ্ধ থাকে তাই Font-Mono দিন।', priority: 'medium', category: '🔤 ফন্ট ও লেখা' },
    { id: 65, label: '🔤 বড় হাতের অক্ষর রূপান্তর (Uppercase)', prompt: 'কোড বা লেবেলগুলোকে স্বয়ংক্রিয়ভাবে অল-ক্যাপস বা ক্যাপিটাল লেটারে দেখান।', priority: 'medium', category: '🔤 ফন্ট ও লেখা' },
    { id: 66, label: '🔤 বড় টেক্সট ট্রাঙ্কেট (Truncate with Ellipsis)', prompt: 'লম্বা লেখা বেশি হলে স্ক্রিন নষ্ট না করে শেষের দিকে ডট ডট (...) দিয়ে কাটুন।', priority: 'medium', category: '🔤 ফন্ট ও লেখা' },
    { id: 67, label: '🔤 লেটার স্পেসিং উন্নত করুন (Tracking-Tight)', prompt: 'বড় হেডিংয়ের অক্ষরগুলোর ফাঁকা কমিয়ে আধুনিক স্লিম লুক (Tracking-Tight) দিন।', priority: 'medium', category: '🔤 ফন্ট ও লেখা' },
    { id: 68, label: '🔤 লাইন হাইট ঠিক করুন (Leading-Tight)', prompt: 'দুই লাইনের লেখার মাঝখানের অতিরিক্ত ফাঁকা জায়গা কমিয়ে সুসংহত করুন।', priority: 'medium', category: '🔤 ফন্ট ও লেখা' },
    { id: 69, label: '🔤 টেক্সট ড্রপ শ্যাডো যোগ (Drop-Shadow-SM)', prompt: 'লেখার পেছনে সূক্ষ্ম শ্যাডো দিয়ে ব্যাকগ্রাউন্ড থেকে লেখাকে স্পষ্টভাবে ফুটিয়ে তুলুন।', priority: 'medium', category: '🔤 ফন্ট ও লেখা' },
    { id: 70, label: '🔤 ছোট সাবটাইটেল বা ক্যাপশন টেক্সট যোগ', prompt: 'প্রধান শিরোনামের নিচে হালকা ছোট অক্ষরে একটি সহায়ক বিবরণ বা ক্যাপশন দিন।', priority: 'medium', category: '🔤 ফন্ট ও লেখা' },
    { id: 71, label: '⚡ ক্লিকে তাৎক্ষণিক লোডিং স্পিনার', prompt: 'এই বাটনে ক্লিক করলে যেন তাৎক্ষণিক লোডিং বা স্পিনার অ্যানিমেশন দেখায়।', priority: 'medium', category: '⚡ বাটন ও ক্লিক' },
    { id: 72, label: '💫 পালস লাইভ ইন্ডিকেটর যোগ', prompt: 'এখানে একটি জীবন্ত পালসিং (Pulsing Dot) স্ট্যাটাস বা লাইভ ইন্ডিকেটর যুক্ত করুন।', priority: 'medium', category: '⚡ বাটন ও ক্লিক' },
    { id: 73, label: '🖱️ মাউস নিলে স্কেল বড় হওয়া (Hover:Scale-105)', prompt: 'বাটনের ওপর মাউস আনলে বাটনটি হালকা বড় হয়ে আকর্ষণীয় ইন্টারঅ্যাকশন দেখাবে।', priority: 'medium', category: '⚡ বাটন ও ক্লিক' },
    { id: 74, label: '🔘 মাউস নিলে ব্যাকগ্রাউন্ড উজ্জ্বল হওয়া (Hover:Bg)', prompt: 'বাটনে মাউস আনলে ব্যাকগ্রাউন্ড কালার হালকা পরিবর্তন বা উজ্জ্বল হবে।', priority: 'medium', category: '⚡ বাটন ও ক্লিক' },
    { id: 75, label: '👆 ক্লিকে পুশ-ডাউন অ্যানিমেশন (Active:Scale-95)', prompt: 'বাটনে চাপ দিলে বাটনটি হালকা ভেতরের দিকে দাববে (Active:Scale-95)।', priority: 'medium', category: '⚡ বাটন ও ক্লিক' },
    { id: 76, label: '🔒 বাটন ডিসেবল ও ওপাসিটি ৫০% করুন', prompt: 'প্রক্রিয়া চলাকালীন বাটনটি ডিসেবল করুন এবং হালকা অস্বচ্ছ (Opacity-50) রাখুন।', priority: 'medium', category: '⚡ বাটন ও ক্লিক' },
    { id: 77, label: '🏷️ বাটনের সাথে বর্ণনামূলক টুলটিপ যোগ', prompt: 'বাটনের ওপর মাউস আনলে বাটনের কাজ পরিষ্কারভাবে বোঝানোর জন্য টুলটিপ দেখান।', priority: 'medium', category: '⚡ বাটন ও ক্লিক' },
    { id: 78, label: '📐 বাটনের সাইজ বড় ও ক্লিকেবল করুন', prompt: 'মোবাইলে সহজে আঙুল দিয়ে ট্যাপ করার জন্য বাটনের উচ্চতা ও প্যাডিং বড় করুন।', priority: 'medium', category: '⚡ বাটন ও ক্লিক' },
    { id: 79, label: '📏 বাটনকে কমপ্যাক্ট ও ছোট করুন', prompt: 'জায়গা বাঁচাতে বাটনটির সাইজ ছোট ও মিনিমালিস্টিক করুন।', priority: 'medium', category: '⚡ বাটন ও ক্লিক' },
    { id: 80, label: '🎨 বাটনে প্রাইমারি অ্যাকসেন্ট কালার দিন', prompt: 'প্রধান ও সবচেয়ে গুরুত্বপূর্ণ বাটনে ব্র্যান্ডের মূল উজ্জ্বল কালার প্রদান করুন।', priority: 'medium', category: '⚡ বাটন ও ক্লিক' },
    { id: 81, label: '⚠️ বাটনে সতর্কতামূলক লাল/রোজ কালার দিন', prompt: 'ডিলিট বা ক্যানসেলের মতো ঝুঁকিপূর্ণ বাটনে লাল বা রোজ কালার দিন।', priority: 'medium', category: '⚡ বাটন ও ক্লিক' },
    { id: 82, label: '✅ বাটনে সাকসেস গ্রিন কালার দিন', prompt: 'নিশ্চিতকরণ বা সম্পন্ন করার বাটনে আকর্ষণীয় সবুজ কালার প্রয়োগ করুন।', priority: 'medium', category: '⚡ বাটন ও ক্লিক' },
    { id: 83, label: '🔘 বাটনে আউটলাইন/বর্ডার স্টাইল দিন', prompt: 'সলিড ব্যাকগ্রাউন্ডের বদলে মার্জিত বর্ডার আউটলাইন বাটন স্টাইল দিন।', priority: 'medium', category: '⚡ বাটন ও ক্লিক' },
    { id: 84, label: '⬅️ আইকন বামে ও লেখা ডানে সাজান', prompt: 'বাটনের ভেতরে আইকনটি সবসময় লেখার বামে সুন্দর ব্যবধানে সাজিয়ে রাখুন।', priority: 'medium', category: '⚡ বাটন ও ক্লিক' },
    { id: 85, label: '➡️ আইকন ডানে ও লেখা বামে সাজান', prompt: 'বাটনের ভেতরে লেখা বামে এবং ড্রপডাউন বা নেভিগেশন আইকন ডানে রাখুন।', priority: 'medium', category: '⚡ বাটন ও ক্লিক' },
    { id: 86, label: '📝 ইনপুট ফিল্ডে ফোকাস রিং দিন (Focus:Ring-2)', prompt: 'ইনপুট বক্সে ক্লিক করলে চারপাশে একটি সুন্দর রঙিন ফোকাস রিং জ্বলে উঠুক।', priority: 'normal', category: '🛠️ ফর্ম ও টুলস' },
    { id: 87, label: '💬 স্পষ্ট প্লেসহোল্ডার টেক্সট যোগ', prompt: 'ইনপুট বক্সে ব্যবহারকারীকে পথ দেখানোর জন্য পরিষ্কার ও পূর্ণাঙ্গ প্লেসহোল্ডার দিন।', priority: 'normal', category: '🛠️ ফর্ম ও টুলস' },
    { id: 88, label: '❌ ইনপুট এক ক্লিকে ক্লিয়ার করার অপশন', prompt: 'ইনপুট বক্সের ভেতরে লেখা এক ক্লিকে মুছে ফেলার জন্য একটি ছোট (X) বাটন দিন।', priority: 'normal', category: '🛠️ ফর্ম ও টুলস' },
    { id: 89, label: '🔒 ইনপুট রিড-অনলি বা লকড মোড', prompt: 'তথ্য প্রদর্শন ঠিক রেখে যাতে অনাকাঙ্ক্ষিত পরিবর্তন না হয় সেজন্য ফিল্ডটি লক রাখুন।', priority: 'normal', category: '🛠️ ফর্ম ও টুলস' },
    { id: 90, label: '📅 আজকের তারিখ এক ক্লিকে সিলেক্ট', prompt: 'তারিখ নির্বাচন ফিল্ডে আজকের তারিখ দ্রুত বসানোর জন্য একটি চটজলদি বাটন দিন।', priority: 'normal', category: '🛠️ ফর্ম ও টুলস' },
    { id: 91, label: '🔄 ফর্ম বা ইনপুট রিসেট বাটন যোগ', prompt: 'ফর্মের সমস্ত ফিল্ড ডিফল্ট অবস্থায় ফিরিয়ে আনার জন্য রিসেট বাটন দিন।', priority: 'normal', category: '🛠️ ফর্ম ও টুলস' },
    { id: 92, label: '📋 এক ক্লিকে ডেটা কপি ও শেয়ার', prompt: 'রোগীর তথ্য বা সিরিয়াল লিঙ্ক এক ক্লিকে ক্লিপবোর্ডে কপি ও শেয়ার করার ব্যবস্থা রাখুন।', priority: 'normal', category: '🛠️ ফর্ম ও টুলস' },
    { id: 93, label: '📥 Excel / CSV ফাইলে ডাউনলোড সুবিধা', prompt: 'এই তালিকার পুরো ডেটা সরাসরি এক্সেল বা সিএসভি শিট আকারে ডাউনলোডের অপশন দিন।', priority: 'normal', category: '🛠️ ফর্ম ও টুলস' },
    { id: 94, label: '💾 সম্পূর্ণ JSON ব্যাকআপ সংরক্ষণ', prompt: 'সম্পূর্ণ ডেটাবেজের অফলাইন ব্যাকআপ JSON ফাইল হিসেবে সেভ করার বাটন দিন।', priority: 'normal', category: '🛠️ ফর্ম ও টুলস' },
    { id: 95, label: '🖨️ প্রিন্ট ফ্রেন্ডলি ভিউ তৈরি করুন', prompt: 'এই অংশটি কাগজে প্রিন্ট করার জন্য ক্লিন ব্ল্যাক-অ্যান্ড-হোয়াইট প্রিন্ট স্টাইল দিন।', priority: 'normal', category: '🛠️ ফর্ম ও টুলস' },
    { id: 96, label: '⌨️ কিবোর্ড শর্টকাট (Hotkeys) সক্রিয় করুন', prompt: 'মাউস ছাড়াই কিবোর্ডের বোতাম চেপে দ্রুত কাজ করার হটকি সাপোর্ট দিন।', priority: 'normal', category: '🛠️ ফর্ম ও টুলস' },
    { id: 97, label: '🏷️ কালার-কোডেড স্ট্যাটাস ট্যাগ যোগ', prompt: 'পেন্ডিং, ডাকা হচ্ছে, সম্পন্ন ইত্যাদি স্ট্যাটাসের আলাদা রঙিন ট্যাগ দিন।', priority: 'normal', category: '🛠️ ফর্ম ও টুলস' },
    { id: 98, label: '⏱️ আনুমানিক সময় ও কাউন্টডাউন টাইমার', prompt: 'রোগীর সিরিয়াল আসতে আর আনুমানিক কত মিনিট লাগবে তা কাউন্টডাউনে দেখান।', priority: 'normal', category: '🛠️ ফর্ম ও টুলস' },
    { id: 99, label: '🔔 গুরুত্বপূর্ণ কাজের পর কনফার্মেশন প্রম্পট', prompt: 'রোগী ডিলিট বা তারিখ ক্লিয়ারের আগে অ্যাডমিন পাসওয়ার্ড বা কনফার্মেশন চান।', priority: 'normal', category: '🛠️ ফর্ম ও টুলস' },
    { id: 100, label: '🔄 লাইভ ক্লাউড ডাটা রিফ্রেশ হ্যান্ডলার', prompt: 'ম্যানুয়ালি ক্লাউড থেকে তাৎক্ষণিক লেটেস্ট ডাটা টানার লাইভ হ্যান্ডলার দিন।', priority: 'normal', category: '🛠️ ফর্ম ও টুলস' }
  ];

  const filteredPresetsList = useMemo(() => {
    let list = SELECT_ASK_PRESETS;
    if (presetCategoryFilter !== 'all') {
      list = list.filter(p => p.category === presetCategoryFilter);
    }
    if (presetSearchTerm.trim()) {
      const q = presetSearchTerm.trim().toLowerCase();
      list = list.filter(p => p.label.toLowerCase().includes(q) || p.prompt.toLowerCase().includes(q));
    }
    return list;
  }, [presetCategoryFilter, presetSearchTerm]);

  const getElementContextDetails = useCallback((target) => {
    if (!target) return { tag: 'element', role: 'উপাদান', section: 'মূল অ্যাপ', text: '' };
    const tag = target.tagName ? target.tagName.toLowerCase() : 'element';
    const rawText = (target.innerText || target.placeholder || target.value || target.getAttribute('title') || target.getAttribute('aria-label') || '').trim();
    const cleanText = rawText.replace(/\s+/g, ' ').slice(0, 80);

    let section = 'মূল অ্যাপ';
    if (target.closest('header')) {
      section = 'হেডার বার (Header)';
    } else if (target.closest('nav')) {
      section = 'নেভিগেশন মেনু (Navigation)';
    } else if (target.closest('table')) {
      section = 'রোগীর সিরিয়াল তালিকা টেবিল';
    } else if (activeTab === 'register') {
      section = 'নতুন সিরিয়াল ফরম';
    } else if (activeTab === 'queue') {
      section = 'লাইভ কিউ ড্যাশবোর্ড';
    } else if (activeTab === 'patientId') {
      section = 'Patient ID ও হেলথ কার্ড প্যানেল';
    } else if (activeTab === 'reports') {
      section = 'রিপোর্ট ও হিস্ট্রি';
    } else if (activeTab === 'team') {
      section = 'টিম ও ক্লাউড সিঙ্ক';
    } else if (activeTab === 'settings') {
      section = 'সিস্টেম সেটিংস';
    }

    let role = tag;
    if (tag === 'button') role = 'বাটন (Button)';
    else if (tag === 'input') role = `ইনপুট ফিল্ড (${target.type || 'text'})`;
    else if (tag === 'select') role = 'ড্রপডাউন (Select)';
    else if (tag === 'textarea') role = 'টেক্সট এরিয়া (Textarea)';
    else if (['h1', 'h2', 'h3', 'h4'].includes(tag)) role = `হেডিং (${tag.toUpperCase()})`;
    else if (tag === 'span' || tag === 'p') role = 'টেক্সট / লেবেল';
    else if (tag === 'th' || tag === 'td') role = 'টেবিল সেল';

    return {
      tag,
      role,
      section,
      text: cleanText || `${role} (${section})`
    };
  }, [activeTab]);

  const handlePageInspectClick = useCallback((e) => {
    if (!selectAndAskMode) return;
    if (e.target.closest('[data-select-ask-ignore="true"]')) return;
    e.preventDefault();
    e.stopPropagation();

    const info = getElementContextDetails(e.target);
    const rect = e.target.getBoundingClientRect();
    const itemWithRect = {
      ...info,
      id: `sel-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      rect: {
        top: rect.top + window.scrollY,
        left: rect.left + window.scrollX,
        width: rect.width,
        height: rect.height
      }
    };

    const isMultiSelectKey = e.ctrlKey || e.metaKey || isCtrlMultiMode;

    if (isMultiSelectKey) {
      setSelectedElementsList((prev) => {
        const existsIndex = prev.findIndex(
          (p) => p.text === info.text && p.tag === info.tag && p.section === info.section
        );
        if (existsIndex >= 0) {
          return prev.filter((_, idx) => idx !== existsIndex);
        } else {
          return [...prev, itemWithRect];
        }
      });
      return;
    }

    if (selectedElementsList.length > 0) {
      const exists = selectedElementsList.some(
        (p) => p.text === info.text && p.tag === info.tag && p.section === info.section
      );
      const finalList = exists ? selectedElementsList : [...selectedElementsList, itemWithRect];
      setSelectedElementsList(finalList);
      setSelectedElementInfo(finalList[0]);
      setSelectAndAskMode(false);
      setHoveredElementInfo(null);
      setHoverHighlightRect(null);
      return;
    }

    setSelectedElementsList([itemWithRect]);
    setSelectedElementInfo(info);
    setSelectAndAskMode(false);
    setHoveredElementInfo(null);
    setHoverHighlightRect(null);
  }, [selectAndAskMode, isCtrlMultiMode, selectedElementsList, getElementContextDetails]);

  const handlePageInspectMove = useCallback((e) => {
    if (!selectAndAskMode) return;
    if (e.target.closest('[data-select-ask-ignore="true"]')) {
      setHoverHighlightRect(null);
      setHoveredElementInfo(null);
      return;
    }
    const target = e.target;
    if (!target) return;
    try {
      const rect = target.getBoundingClientRect();
      setHoverHighlightRect({
        top: rect.top + window.scrollY,
        left: rect.left + window.scrollX,
        width: rect.width,
        height: rect.height
      });
      setHoveredElementInfo(getElementContextDetails(target));
    } catch {}
  }, [selectAndAskMode, getElementContextDetails]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Control' || e.key === 'Meta') {
        setIsCtrlMultiMode(true);
      }
      if (e.key === 'Escape') {
        if (selectAndAskMode) {
          setSelectAndAskMode(false);
          setSelectedElementsList([]);
          setHoverHighlightRect(null);
          setHoveredElementInfo(null);
        } else if (selectedElementInfo || selectedElementsList.length > 0) {
          setSelectedElementInfo(null);
          setSelectedElementsList([]);
        } else if (headerAskMenuOpen) {
          setHeaderAskMenuOpen(false);
        }
      } else if (e.altKey && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        setSelectAndAskMode((prev) => !prev);
        setSelectedElementsList([]);
        setHoverHighlightRect(null);
        setHoveredElementInfo(null);
        setHeaderAskMenuOpen(false);
      }
    };

    const handleKeyUp = (e) => {
      if (e.key === 'Control' || e.key === 'Meta') {
        setIsCtrlMultiMode(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [selectAndAskMode, selectedElementInfo, selectedElementsList, headerAskMenuOpen]);

  const [patientsByDate, setPatientsByDate] = useState(() => {
    try {
      if (typeof window !== 'undefined') {
        const room = new URLSearchParams(window.location.search).get('room') || DEFAULT_CHANNEL_ID;
        const cached = localStorage.getItem(`amh_patients_${room}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && typeof parsed === 'object') return parsed;
        }
      }
    } catch {}
    return { [TODAY_KEY]: [] };
  });

  const [patientIdPrefix, setPatientIdPrefix] = useState('AMH');
  const [patientIdSearch, setPatientIdSearch] = useState('');
  const [customPatientIdInput, setCustomPatientIdInput] = useState('');
  const [idFormName, setIdFormName] = useState('');
  const [idFormDob, setIdFormDob] = useState('');
  const [idFormRegDate, setIdFormRegDate] = useState(TODAY_KEY);
  const [idFormAgeYears, setIdFormAgeYears] = useState('২৫');
  const [idFormAgeMonths, setIdFormAgeMonths] = useState('০');
  const [idFormAgeDays, setIdFormAgeDays] = useState('০');
  const [idFormPhone, setIdFormPhone] = useState('');
  const [idFormBloodGroup, setIdFormBloodGroup] = useState('');
  const [idFormNotes, setIdFormNotes] = useState('');
  const [patientIdDirectory, setPatientIdDirectory] = useState(() => {
    try {
      if (typeof window !== 'undefined') {
        const room = new URLSearchParams(window.location.search).get('room') || DEFAULT_CHANNEL_ID;
        const cached = localStorage.getItem(`amh_directory_${room}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) return parsed;
        }
      }
    } catch {}
    return [];
  });

  const [selectedIdCardPatient, setSelectedIdCardPatient] = useState(null);
  const [copiedPatientId, setCopiedPatientId] = useState('');
  const [quickSerialToast, setQuickSerialToast] = useState('');
  const [patientIdImportToast, setPatientIdImportToast] = useState('');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [editingPatientIdRecord, setEditingPatientIdRecord] = useState(null);
  const [editPidName, setEditPidName] = useState('');
  const [editPidDob, setEditPidDob] = useState('');
  const [editPidAgeYears, setEditPidAgeYears] = useState('');
  const [editPidAgeMonths, setEditPidAgeMonths] = useState('');
  const [editPidAgeDays, setEditPidAgeDays] = useState('');
  const [editPidPhone, setEditPidPhone] = useState('');
  const [editPidBloodGroup, setEditPidBloodGroup] = useState('');
  const [editPidNotes, setEditPidNotes] = useState('');
  const [ageDays, setAgeDays] = useState('০');
  const [currentTimeTick, setCurrentTimeTick] = useState(Date.now());
  const [chamberStartTime, setChamberStartTime] = useState('16:00');
  const [avgServiceMinutes, setAvgServiceMinutes] = useState(3);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(true);

  const [patientName, setPatientName] = useState('');
  const [ageYears, setAgeYears] = useState('২৫');
  const [ageMonths, setAgeMonths] = useState('০');
  const [appointmentDate, setAppointmentDate] = useState(TODAY_KEY);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [openAgePanel, setOpenAgePanel] = useState(true);
  const [openDatePanel, setOpenDatePanel] = useState(true);
  const [openPhonePanel, setOpenPhonePanel] = useState(true);
  const [openSymptomsPanel, setOpenSymptomsPanel] = useState(true);

  const [queueSelectedDate, setQueueSelectedDate] = useState(TODAY_KEY);
  const [reportSelectedDate, setReportSelectedDate] = useState(TODAY_KEY);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [lastDeletedDateBackup, setLastDeletedDateBackup] = useState(null);
  const [editingMember, setEditingMember] = useState(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('');
  const [editPin, setEditPin] = useState('');

  const [adminAuthModal, setAdminAuthModal] = useState({
    isOpen: false,
    actionType: null,
    targetData: null,
    title: '',
    description: '',
    error: '',
    passwordInput: ''
  });

  const clientSessionId = useRef(`DEVICE-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`);
  const logicalClockRef = useRef(Date.now());
  const processedMsgIdsRef = useRef(new Set());
  const mqttClientsRef = useRef([]);
  const bcRef = useRef(null);

  const getNextLogicalTime = useCallback(() => {
    const now = Date.now();
    const next = Math.max(now, logicalClockRef.current + 1);
    logicalClockRef.current = next;
    return next;
  }, []);

  const themeStyles = useMemo(() => {
    return {
      wrapper: 'min-h-screen bg-slate-100 text-slate-800',
      header: 'bg-emerald-800 border-b border-emerald-900 text-white shadow-md relative sm:sticky sm:top-0 z-40',
      card: 'bg-white border border-slate-200 rounded-2xl text-slate-800 shadow-sm',
      subCard: 'bg-slate-50 border border-slate-200 rounded-xl text-slate-800',
      input: 'bg-slate-50 border border-slate-300 text-slate-800 focus:ring-2 focus:ring-emerald-600 focus:bg-white rounded-xl',
      buttonPrimary: 'bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl transition shadow-sm',
      navActive: 'bg-slate-100 text-emerald-900 shadow-sm font-black',
      navInactive: 'text-emerald-100 hover:bg-emerald-700/60',
      badgeChild: 'bg-blue-600 text-white',
      badgeGen: 'bg-emerald-700 text-white'
    };
  }, []);

  const upcomingSevenDays = useMemo(() => {
    const list = [];
    const baseDate = new Date();
    for (let i = 0; i <= 6; i++) {
      const d = new Date(baseDate);
      d.setDate(baseDate.getDate() + i);
      const iso = d.toISOString().split('T')[0];
      let label = '';
      if (i === 0) label = 'আজ';
      else if (i === 1) label = 'কাল';
      else label = `+${toBengaliDigits(i)} দিন`;

      list.push({ isoDate: iso, label });
    }
    return list;
  }, [currentTimeTick]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTimeTick(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!auth) return;
    let isMounted = true;
    const initCloudAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.warn('Cloud auth error:', err);
      }
    };
    initCloudAuth();
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (isMounted && user) setCloudUser(user);
    });
    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const latestStateRef = useRef({
    patientsByDate,
    patientIdDirectory,
    deletedDates,
    teamMembers,
    chamberStartTime,
    avgServiceMinutes,
    whatsappTemplate,
    clinicNameState,
    doctorTitleState,
    patientIdPrefix,
    settingsUpdatedAt: 0
  });

  useEffect(() => {
    latestStateRef.current = {
      ...latestStateRef.current,
      patientsByDate,
      patientIdDirectory,
      deletedDates,
      teamMembers,
      chamberStartTime,
      avgServiceMinutes,
      whatsappTemplate,
      clinicNameState,
      doctorTitleState,
      patientIdPrefix
    };
  }, [
    patientsByDate,
    patientIdDirectory,
    deletedDates,
    teamMembers,
    chamberStartTime,
    avgServiceMinutes,
    whatsappTemplate,
    clinicNameState,
    doctorTitleState,
    patientIdPrefix
  ]);

  const applyIncomingSyncPayload = useCallback((rawPacket, options = {}) => {
    if (!rawPacket || typeof rawPacket !== 'object') return false;

    const data = rawPacket.state && typeof rawPacket.state === 'object'
      ? { ...rawPacket, ...rawPacket.state }
      : rawPacket;

    if (!options.allowSelf && data.senderId && data.senderId === clientSessionId.current) {
      return false;
    }

    if (!options.forceApply && data.messageId) {
      if (processedMsgIdsRef.current.has(data.messageId)) return false;
      processedMsgIdsRef.current.add(data.messageId);
      if (processedMsgIdsRef.current.size > 500) {
        const firstKey = processedMsgIdsRef.current.values().next().value;
        processedMsgIdsRef.current.delete(firstKey);
      }
    }

    const incomingVer = Number(data.updatedAt) || 0;
    if (incomingVer > logicalClockRef.current) {
      logicalClockRef.current = incomingVer;
    }

    const safeRoomKey = normalizeRoomKey(syncChannelId);
    const currentLocal = latestStateRef.current;

    let incPatientsMap = null;
    if (data.patientsByDate && typeof data.patientsByDate === 'object') {
      incPatientsMap = data.patientsByDate;
    } else if (data.patientsByDateJson) {
      try {
        incPatientsMap = JSON.parse(data.patientsByDateJson);
      } catch {}
    }

    let incDirList = null;
    if (Array.isArray(data.patientIdDirectory)) {
      incDirList = data.patientIdDirectory;
    } else if (data.patientIdDirectoryJson) {
      try {
        incDirList = JSON.parse(data.patientIdDirectoryJson);
      } catch {}
    }

    let incDeletedDates = null;
    if (data.deletedDates && typeof data.deletedDates === 'object') {
      incDeletedDates = data.deletedDates;
    } else if (data.deletedDatesJson) {
      try {
        incDeletedDates = JSON.parse(data.deletedDatesJson);
      } catch {}
    }

    let incTeamList = null;
    if (Array.isArray(data.teamMembers)) {
      incTeamList = data.teamMembers;
    } else if (data.teamMembersJson) {
      try {
        incTeamList = JSON.parse(data.teamMembersJson);
      } catch {}
    }

    const mergedDeletedDates = { ...(currentLocal.deletedDates || {}) };
    if (incDeletedDates && typeof incDeletedDates === 'object') {
      Object.entries(incDeletedDates).forEach(([dKey, ts]) => {
        const numTs = Number(ts) || 0;
        if (numTs > (mergedDeletedDates[dKey] || 0)) {
          mergedDeletedDates[dKey] = numTs;
        }
        if (numTs > logicalClockRef.current) {
          logicalClockRef.current = numTs;
        }
      });
    }

    let finalPatientsMap = currentLocal.patientsByDate;
    if (incPatientsMap && typeof incPatientsMap === 'object') {
      const nextMap = {};
      const allDates = new Set([
        ...Object.keys(currentLocal.patientsByDate || {}),
        ...Object.keys(incPatientsMap || {})
      ]);

      allDates.forEach((dKey) => {
        const delTs = Number(mergedDeletedDates[dKey]) || 0;
        const locArr = Array.isArray(currentLocal.patientsByDate?.[dKey]) ? currentLocal.patientsByDate[dKey] : [];
        const incArr = Array.isArray(incPatientsMap?.[dKey]) ? incPatientsMap[dKey] : [];
        const byId = new Map();

        locArr.forEach((p) => {
          if (!p || !p.id) return;
          const pTs = Number(p.updatedTimestamp || p.completedTimestamp || p.calledTimestamp || p.registeredTimestamp || 0);
          if (pTs > logicalClockRef.current) logicalClockRef.current = pTs;
          if (delTs > 0 && pTs <= delTs) return;
          byId.set(p.id, p);
        });

        incArr.forEach((p) => {
          if (!p || !p.id) return;
          const pTs = Number(p.updatedTimestamp || p.completedTimestamp || p.calledTimestamp || p.registeredTimestamp || 0);
          if (pTs > logicalClockRef.current) logicalClockRef.current = pTs;
          if (delTs > 0 && pTs <= delTs) return;
          const existing = byId.get(p.id);
          if (!existing) {
            byId.set(p.id, p);
          } else {
            const exTs = Number(existing.updatedTimestamp || existing.completedTimestamp || existing.calledTimestamp || existing.registeredTimestamp || 0);
            if (pTs >= exTs) {
              byId.set(p.id, { ...existing, ...p });
            }
          }
        });

        const combined = Array.from(byId.values()).sort(
          (a, b) => (a.registeredTimestamp || 0) - (b.registeredTimestamp || 0)
        );
        const usedSerials = new Set();
        const collisionResolved = combined.map((p) => {
          let s = Number(p.serialNumber) || (p.isChildUnder4 ? 2 : 1);
          if (!usedSerials.has(s)) {
            usedSerials.add(s);
            return p;
          }
          while (usedSerials.has(s)) {
            s += 2;
          }
          usedSerials.add(s);
          return { ...p, serialNumber: s };
        });

        collisionResolved.sort((a, b) => (a.serialNumber || 0) - (b.serialNumber || 0));
        nextMap[dKey] = collisionResolved;
      });

      finalPatientsMap = nextMap;
      setPatientsByDate(finalPatientsMap);
    }

    let finalDirList = currentLocal.patientIdDirectory;
    if (Array.isArray(incDirList)) {
      const dirMap = new Map();
      (Array.isArray(currentLocal.patientIdDirectory) ? currentLocal.patientIdDirectory : []).forEach((rec) => {
        const key = rec?.patientCode || rec?.id;
        if (key) dirMap.set(key, rec);
      });
      incDirList.forEach((rec) => {
        const key = rec?.patientCode || rec?.id;
        if (!key) return;
        const incTs = Number(rec.updatedTimestamp || rec.registeredTimestamp || 0);
        if (incTs > logicalClockRef.current) logicalClockRef.current = incTs;
        const existing = dirMap.get(key);
        if (!existing) {
          dirMap.set(key, rec);
        } else {
          const locTs = Number(existing.updatedTimestamp || existing.registeredTimestamp || 0);
          if (incTs >= locTs) {
            dirMap.set(key, { ...existing, ...rec });
          }
        }
      });
      finalDirList = Array.from(dirMap.values()).sort(
        (a, b) => (b.registeredTimestamp || 0) - (a.registeredTimestamp || 0)
      );
      setPatientIdDirectory(finalDirList);
    }

    setDeletedDates(mergedDeletedDates);

    const isNewerSettings = incomingVer >= (currentLocal.settingsUpdatedAt || 0);
    let finalTeam = currentLocal.teamMembers;
    if (Array.isArray(incTeamList) && incTeamList.length > 0 && isNewerSettings) {
      finalTeam = incTeamList;
      setTeamMembers(incTeamList);
    }

    let finalPrefix = currentLocal.patientIdPrefix;
    if (data.patientIdPrefix && isNewerSettings) {
      finalPrefix = data.patientIdPrefix;
      setPatientIdPrefix(data.patientIdPrefix);
    }

    let finalTemplate = currentLocal.whatsappTemplate;
    if (data.whatsappTemplate && isNewerSettings) {
      finalTemplate = data.whatsappTemplate;
      setWhatsappTemplate(data.whatsappTemplate);
      setTempDraftInput(data.whatsappTemplate);
    }

    let finalChamberTime = currentLocal.chamberStartTime;
    if (data.chamberStartTime && isNewerSettings) {
      finalChamberTime = data.chamberStartTime;
      setChamberStartTime(data.chamberStartTime);
    }

    let finalAvgMins = currentLocal.avgServiceMinutes;
    if (data.avgServiceMinutes && isNewerSettings) {
      finalAvgMins = Number(data.avgServiceMinutes) || 3;
      setAvgServiceMinutes(finalAvgMins);
    }

    if (data.clinicNameState && isNewerSettings) {
      setClinicNameState(data.clinicNameState);
      setTempClinicName(data.clinicNameState);
    }
    if (data.doctorTitleState && isNewerSettings) {
      setDoctorTitleState(data.doctorTitleState);
      setTempDoctorTitle(data.doctorTitleState);
    }

    latestStateRef.current = {
      ...currentLocal,
      patientsByDate: finalPatientsMap,
      patientIdDirectory: finalDirList,
      deletedDates: mergedDeletedDates,
      teamMembers: finalTeam,
      chamberStartTime: finalChamberTime,
      avgServiceMinutes: finalAvgMins,
      whatsappTemplate: finalTemplate,
      patientIdPrefix: finalPrefix,
      settingsUpdatedAt: Math.max(currentLocal.settingsUpdatedAt || 0, incomingVer)
    };

    try {
      localStorage.setItem(`amh_patients_${safeRoomKey}`, JSON.stringify(finalPatientsMap));
      localStorage.setItem(`amh_directory_${safeRoomKey}`, JSON.stringify(finalDirList));
      localStorage.setItem(`amh_deleted_dates_${safeRoomKey}`, JSON.stringify(mergedDeletedDates));
      localStorage.setItem(`amh_sync_payload_${safeRoomKey}`, JSON.stringify({
        updatedAt: Math.max(incomingVer, Date.now()),
        patientsByDate: finalPatientsMap,
        patientIdDirectory: finalDirList,
        deletedDates: mergedDeletedDates,
        teamMembers: finalTeam,
        chamberStartTime: finalChamberTime,
        avgServiceMinutes: finalAvgMins,
        whatsappTemplate: finalTemplate,
        patientIdPrefix: finalPrefix
      }));
    } catch {}

    const timeStr = new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setLastSyncedAtText(timeStr);
    setSyncStatus('connected');
    return true;
  }, [syncChannelId]);

  const broadcastFullState = useCallback(async (
    nextPatientsMap,
    nextTeam,
    nextChamberTime,
    nextAvgMins,
    nextTemplate,
    nextDir,
    nextClinicName,
    nextDocTitle,
    nextPrefix,
    nextDeletedDates
  ) => {
    const nowVer = getNextLogicalTime();
    const safeRoomKey = normalizeRoomKey(syncChannelId);
    const msgId = `${clientSessionId.current}-${nowVer}-${Math.random().toString(36).substring(2, 7)}`;
    processedMsgIdsRef.current.add(msgId);

    const cur = latestStateRef.current;
    const currentPatients = nextPatientsMap !== undefined ? nextPatientsMap : cur.patientsByDate;
    const currentTeam = nextTeam !== undefined ? nextTeam : cur.teamMembers;
    const currentDir = nextDir !== undefined ? nextDir : cur.patientIdDirectory;
    const currentDeleted = nextDeletedDates !== undefined ? nextDeletedDates : cur.deletedDates;
    const currentChamber = nextChamberTime !== undefined ? nextChamberTime : cur.chamberStartTime;
    const currentAvg = nextAvgMins !== undefined ? nextAvgMins : cur.avgServiceMinutes;
    const currentTpl = nextTemplate !== undefined ? nextTemplate : cur.whatsappTemplate;
    const currentClinic = nextClinicName !== undefined ? nextClinicName : cur.clinicNameState;
    const currentDoc = nextDocTitle !== undefined ? nextDocTitle : cur.doctorTitleState;
    const currentPrefix = nextPrefix !== undefined ? nextPrefix : cur.patientIdPrefix;

    latestStateRef.current = {
      patientsByDate: currentPatients,
      patientIdDirectory: currentDir,
      deletedDates: currentDeleted,
      teamMembers: currentTeam,
      chamberStartTime: currentChamber,
      avgServiceMinutes: currentAvg,
      whatsappTemplate: currentTpl,
      clinicNameState: currentClinic,
      doctorTitleState: currentDoc,
      patientIdPrefix: currentPrefix,
      settingsUpdatedAt: nowVer
    };

    const packetObj = {
      action: 'UPDATE_SYNC',
      messageId: msgId,
      updatedAt: nowVer,
      senderId: clientSessionId.current,
      senderName: currentUser?.name || 'স্টাফ',
      patientsByDate: currentPatients,
      patientIdDirectory: currentDir,
      deletedDates: currentDeleted,
      teamMembers: currentTeam,
      chamberStartTime: currentChamber,
      avgServiceMinutes: currentAvg,
      whatsappTemplate: currentTpl,
      clinicNameState: currentClinic,
      doctorTitleState: currentDoc,
      patientIdPrefix: currentPrefix
    };

    const packetJsonStr = JSON.stringify(packetObj);

    try {
      localStorage.setItem(`amh_patients_${safeRoomKey}`, JSON.stringify(currentPatients));
      localStorage.setItem(`amh_directory_${safeRoomKey}`, JSON.stringify(currentDir));
      localStorage.setItem(`amh_deleted_dates_${safeRoomKey}`, JSON.stringify(currentDeleted));
      localStorage.setItem(`amh_sync_payload_${safeRoomKey}`, packetJsonStr);
      localStorage.setItem(`amh_sync_ver_${safeRoomKey}`, String(nowVer));
    } catch {}

    try {
      if (bcRef.current) {
        bcRef.current.postMessage(packetObj);
      } else if (typeof BroadcastChannel !== 'undefined') {
        const tempBc = new BroadcastChannel(`clinic_sync_${safeRoomKey}`);
        tempBc.postMessage(packetObj);
        setTimeout(() => {
          try { tempBc.close(); } catch {}
        }, 800);
      }
    } catch {}

    const stateTopic = `amh_sync_v7/${safeRoomKey}/state`;
    publishWithChunking(mqttClientsRef.current, stateTopic, packetJsonStr, clientSessionId.current);

    if (db && cloudUser) {
      try {
        const firestoreDoc = {
          messageId: msgId,
          updatedAt: nowVer,
          senderId: clientSessionId.current || 'anon',
          patientsByDateJson: JSON.stringify(currentPatients || {}),
          patientIdDirectoryJson: JSON.stringify(currentDir || []),
          deletedDatesJson: JSON.stringify(currentDeleted || {}),
          teamMembersJson: JSON.stringify(currentTeam || []),
          chamberStartTime: String(currentChamber || '16:00'),
          avgServiceMinutes: Number(currentAvg) || 3,
          whatsappTemplate: String(currentTpl || ''),
          patientIdPrefix: String(currentPrefix || 'AMH')
        };
        const roomDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'clinic_sync_rooms', safeRoomKey);
        await setDoc(roomDocRef, firestoreDoc, { merge: true });
      } catch (err) {
        console.warn('Firestore push notice:', err);
      }
    }

    const timeStr = new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setLastSyncedAtText(timeStr);
    setSyncStatus('connected');
  }, [cloudUser, syncChannelId, currentUser, getNextLogicalTime]);

  useEffect(() => {
    const safeRoomKey = normalizeRoomKey(syncChannelId);
    const stateTopic = `amh_sync_v7/${safeRoomKey}/state`;
    const cmdTopic = `amh_sync_v7/${safeRoomKey}/cmd`;
    let isMounted = true;

    try {
      localStorage.setItem('amh_active_room_key', safeRoomKey);
    } catch {}

    try {
      const localCached = localStorage.getItem(`amh_sync_payload_${safeRoomKey}`);
      if (localCached) {
        applyIncomingSyncPayload(JSON.parse(localCached), { allowSelf: true, forceApply: true });
      }
    } catch {}

    const handleStorageChange = (e) => {
      if (e.key === `amh_sync_payload_${safeRoomKey}` && e.newValue) {
        try {
          applyIncomingSyncPayload(JSON.parse(e.newValue));
        } catch {}
      }
    };
    window.addEventListener('storage', handleStorageChange);

    let bc = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel(`clinic_sync_${safeRoomKey}`);
        bcRef.current = bc;
        bc.onmessage = (ev) => {
          if (ev.data) applyIncomingSyncPayload(ev.data);
        };
      } catch {}
    }

    const hasLocalDataToShare = () => {
      const cur = latestStateRef.current;
      const totalPatients = Object.values(cur.patientsByDate || {}).reduce(
        (acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0),
        0
      );
      const totalIds = Array.isArray(cur.patientIdDirectory) ? cur.patientIdDirectory.length : 0;
      return totalPatients > 0 || totalIds > 0;
    };

    const chunkAssembler = createChunkAssembler((assembledPacket) => {
      if (!isMounted) return;
      applyIncomingSyncPayload(assembledPacket);
    });

    const activeClients = [];
    const updateConnectedCount = () => {
      if (!isMounted) return;
      const count = activeClients.filter((c) => c && c.connected).length;
      setConnectedBrokersCount(count);
      if (count > 0) setSyncStatus('connected');
    };

    MQTT_BROKERS.forEach((brokerUrl, idx) => {
      const conn = createNativeMqttConnection({
        brokerUrl,
        clientId: `amh7_${idx}_${Math.random().toString(36).substring(2, 10)}`,
        topics: [stateTopic, cmdTopic],
        onConnect: () => {
          if (!isMounted) return;
          updateConnectedCount();

          try {
            conn.publish(
              cmdTopic,
              JSON.stringify({
                action: 'REQUEST_SYNC',
                senderId: clientSessionId.current,
                senderName: currentUser?.name || 'স্টাফ',
                time: Date.now()
              })
            );
          } catch {}

          if (hasLocalDataToShare()) {
            const cur = latestStateRef.current;
            const ver = getNextLogicalTime();
            const fullPacket = JSON.stringify({
              action: 'FULL_SYNC',
              messageId: `${clientSessionId.current}-init-${ver}`,
              updatedAt: ver,
              senderId: clientSessionId.current,
              senderName: currentUser?.name || 'স্টাফ',
              patientsByDate: cur.patientsByDate,
              patientIdDirectory: cur.patientIdDirectory,
              deletedDates: cur.deletedDates,
              teamMembers: cur.teamMembers,
              chamberStartTime: cur.chamberStartTime,
              avgServiceMinutes: cur.avgServiceMinutes,
              whatsappTemplate: cur.whatsappTemplate,
              clinicNameState: cur.clinicNameState,
              doctorTitleState: cur.doctorTitleState,
              patientIdPrefix: cur.patientIdPrefix
            });
            publishWithChunking([conn], stateTopic, fullPacket, clientSessionId.current);
          }
        },
        onDisconnect: updateConnectedCount,
        onMessage: (topic, rawText) => {
          if (!isMounted || !rawText) return;
          try {
            if (topic === stateTopic) {
              chunkAssembler.process(rawText);
            } else if (topic === cmdTopic) {
              const packet = JSON.parse(rawText);
              if (!packet || packet.senderId === clientSessionId.current) return;

              if (packet.action === 'REQUEST_SYNC') {
                if (hasLocalDataToShare()) {
                  const cur = latestStateRef.current;
                  const replyVer = getNextLogicalTime();
                  const replyPacket = JSON.stringify({
                    action: 'FULL_SYNC',
                    messageId: `${clientSessionId.current}-${replyVer}`,
                    updatedAt: replyVer,
                    senderId: clientSessionId.current,
                    senderName: currentUser?.name || 'স্টাফ',
                    patientsByDate: cur.patientsByDate,
                    patientIdDirectory: cur.patientIdDirectory,
                    deletedDates: cur.deletedDates,
                    teamMembers: cur.teamMembers,
                    chamberStartTime: cur.chamberStartTime,
                    avgServiceMinutes: cur.avgServiceMinutes,
                    whatsappTemplate: cur.whatsappTemplate,
                    clinicNameState: cur.clinicNameState,
                    doctorTitleState: cur.doctorTitleState,
                    patientIdPrefix: cur.patientIdPrefix
                  });
                  publishWithChunking(activeClients, stateTopic, replyPacket, clientSessionId.current);
                }
              } else if (packet.action === 'PING_TEST') {
                setSyncToast(`📱 "${packet.senderName || 'অন্য ডিভাইস'}" থেকে সিঙ্ক সিগন্যাল এসেছে!`);
                setTimeout(() => setSyncToast(''), 3500);
                try {
                  conn.publish(
                    cmdTopic,
                    JSON.stringify({
                      action: 'PONG_TEST',
                      senderId: clientSessionId.current,
                      senderName: currentUser?.name || 'স্টাফ',
                      time: Date.now()
                    })
                  );
                } catch {}
              } else if (packet.action === 'PONG_TEST') {
                setSyncToast(`⚡ "${packet.senderName || 'অন্য ডিভাইস'}" সাড়া দিয়েছে! লাইভ সংযুক্ত।`);
                setTimeout(() => setSyncToast(''), 4000);
              }
            }
          } catch (err) {
            console.warn('MQTT message error:', err);
          }
        }
      });
      activeClients.push(conn);
    });
    mqttClientsRef.current = activeClients;

    let unsubscribeSnapshot = null;
    if (db && cloudUser) {
      try {
        const roomDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'clinic_sync_rooms', safeRoomKey);
        unsubscribeSnapshot = onSnapshot(
          roomDocRef,
          (snapshot) => {
            if (isMounted && snapshot.exists()) {
              applyIncomingSyncPayload(snapshot.data());
            }
          },
          (err) => {
            console.warn('Firestore snapshot notice:', err);
          }
        );
      } catch {}
    }

    return () => {
      isMounted = false;
      window.removeEventListener('storage', handleStorageChange);
      chunkAssembler.destroy();
      if (bc) {
        try { bc.close(); } catch {}
        bcRef.current = null;
      }
      activeClients.forEach((client) => {
        try { client.close(); } catch {}
      });
      mqttClientsRef.current = [];
      if (unsubscribeSnapshot) {
        try { unsubscribeSnapshot(); } catch {}
      }
    };
  }, [cloudUser, syncChannelId, applyIncomingSyncPayload, getNextLogicalTime, currentUser]);

  const handleManualSyncRefresh = useCallback(async () => {
    setSyncStatus('syncing');
    const safeRoomKey = normalizeRoomKey(syncChannelId);
    const cmdTopic = `amh_sync_v7/${safeRoomKey}/cmd`;

    mqttClientsRef.current.forEach((client) => {
      try {
        if (client && client.connected) {
          client.publish(
            cmdTopic,
            JSON.stringify({
              action: 'REQUEST_SYNC',
              senderId: clientSessionId.current,
              senderName: currentUser?.name || 'স্টাফ',
              time: Date.now()
            })
          );
        }
      } catch {}
    });

    if (db && cloudUser) {
      try {
        const roomDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'clinic_sync_rooms', safeRoomKey);
        const snap = await getDoc(roomDocRef);
        if (snap.exists()) {
          applyIncomingSyncPayload(snap.data(), { forceApply: true });
        }
      } catch {}
    }

    const cur = latestStateRef.current;
    const totalPatients = Object.values(cur.patientsByDate || {}).reduce(
      (acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0),
      0
    );
    const totalIds = Array.isArray(cur.patientIdDirectory) ? cur.patientIdDirectory.length : 0;
    if (totalPatients > 0 || totalIds > 0) {
      await broadcastFullState(
        cur.patientsByDate,
        cur.teamMembers,
        cur.chamberStartTime,
        cur.avgServiceMinutes,
        cur.whatsappTemplate,
        cur.patientIdDirectory,
        cur.clinicNameState,
        cur.doctorTitleState,
        cur.patientIdPrefix,
        cur.deletedDates
      );
    }

    setSyncStatus('connected');
    setSyncToast('✓ মোবাইল ও ওয়েব লাইভ সিঙ্ক সফলভাবে সম্পন্ন হয়েছে!');
    setTimeout(() => setSyncToast(''), 3000);
  }, [cloudUser, syncChannelId, applyIncomingSyncPayload, broadcastFullState, currentUser]);

  const updateDatePatientsList = (targetDate, newListForDate) => {
    const updatedMap = { ...patientsByDate, [targetDate]: newListForDate };
    setPatientsByDate(updatedMap);
    broadcastFullState(updatedMap, teamMembers, chamberStartTime, avgServiceMinutes, whatsappTemplate, patientIdDirectory, undefined, undefined, patientIdPrefix, deletedDates);
  };

  const updateTeamList = (updatedTeam) => {
    setTeamMembers(updatedTeam);
    broadcastFullState(patientsByDate, updatedTeam, chamberStartTime, avgServiceMinutes, whatsappTemplate, patientIdDirectory, undefined, undefined, patientIdPrefix, deletedDates);
  };

  const handleDeviceLogin = (e) => {
    e.preventDefault();
    const member = teamMembers.find(m => m.id === loginUserId);
    if (!member) {
      setLoginError('সঠিক ইউজার নির্বাচন করুন!');
      return;
    }
    if (member.pin !== loginPassword) {
      setLoginError('ভুল পাসওয়ার্ড / পিন কোড! পুনরায় চেষ্টা করুন।');
      return;
    }
    setCurrentUser(member);
    setIsAuthenticated(true);
    setLoginError('');
    setLoginPassword('');
  };

  const executeAdminAction = (actionType, targetData) => {
    if (actionType === 'DELETE_DATE_HISTORY') {
      const targetDate = targetData;
      const previousEntries = patientsByDate[targetDate] || [];
      setLastDeletedDateBackup({ date: targetDate, patients: previousEntries });

      const delTs = getNextLogicalTime();
      const nextDeletedDates = { ...deletedDates, [targetDate]: delTs };
      setDeletedDates(nextDeletedDates);

      const updatedMap = { ...patientsByDate };
      delete updatedMap[targetDate];
      setPatientsByDate(updatedMap);
      broadcastFullState(updatedMap, teamMembers, chamberStartTime, avgServiceMinutes, whatsappTemplate, patientIdDirectory, undefined, undefined, patientIdPrefix, nextDeletedDates);
    } else if (actionType === 'EDIT_MEMBER') {
      const { id, name, role, pin } = targetData;
      const updated = teamMembers.map(m => (m.id === id ? { ...m, name, role, pin } : m));
      updateTeamList(updated);
      if (currentUser?.id === id) {
        const active = updated.find(m => m.id === id);
        if (active) setCurrentUser(active);
      }
      setEditingMember(null);
    } else if (actionType === 'DELETE_MEMBER') {
      const memberId = targetData;
      if (teamMembers.length <= 1) return;
      const updated = teamMembers.filter(m => m.id !== memberId);
      updateTeamList(updated);
      if (currentUser?.id === memberId) setCurrentUser(updated[0]);
      setEditingMember(null);
    }
  };

  const triggerAdminAction = (actionType, targetData, title, description) => {
    if (currentUser?.isAdmin) {
      executeAdminAction(actionType, targetData);
      return;
    }
    setAdminAuthModal({
      isOpen: true,
      actionType,
      targetData,
      title: title || 'অ্যাডমিন অনুমোদন আবশ্যক',
      description: description || 'এই কাজটি সম্পন্ন করতে অ্যাডমিন পাসওয়ার্ড দিন',
      error: '',
      passwordInput: ''
    });
  };

  const handleConfirmAdminAuth = (e) => {
    e.preventDefault();
    const adminUser = teamMembers.find(m => m.isAdmin) || { pin: 'Admin123' };
    if (adminAuthModal.passwordInput !== adminUser.pin && adminAuthModal.passwordInput !== 'Admin123') {
      setAdminAuthModal(prev => ({ ...prev, error: 'ভুল অ্যাডমিন পাসওয়ার্ড!' }));
      return;
    }
    executeAdminAction(adminAuthModal.actionType, adminAuthModal.targetData);
    setAdminAuthModal({
      isOpen: false,
      actionType: null,
      targetData: null,
      title: '',
      description: '',
      error: '',
      passwordInput: ''
    });
  };

  const handleRestoreDeletedData = () => {
    if (!lastDeletedDateBackup) return;
    const { date, patients: backupList } = lastDeletedDateBackup;
    const restoreTs = getNextLogicalTime();
    const restoredPatients = backupList.map(p => ({ ...p, updatedTimestamp: restoreTs }));
    const nextDeletedDates = { ...deletedDates };
    delete nextDeletedDates[date];
    setDeletedDates(nextDeletedDates);
    const updatedMap = { ...patientsByDate, [date]: restoredPatients };
    setPatientsByDate(updatedMap);
    broadcastFullState(updatedMap, teamMembers, chamberStartTime, avgServiceMinutes, whatsappTemplate, patientIdDirectory, undefined, undefined, patientIdPrefix, nextDeletedDates);
    setLastDeletedDateBackup(null);
  };

  const getProjectedCallTime = useCallback((patient, listForDate) => {
    if (patient.status !== 'WAITING') {
      if (patient.status === 'CALLED') return 'বর্তমানে ডাকা হচ্ছে';
      if (patient.status === 'COMPLETED') return 'সেবা সম্পন্ন';
      if (patient.status === 'ABSENT') return 'অনুপস্থিত';
      return 'স্থগিত / বাতিল';
    }

    const currentList = listForDate || [];
    const waitingSorted = currentList.filter(p => p.status === 'WAITING').sort((a, b) => a.serialNumber - b.serialNumber);
    const index = waitingSorted.findIndex(p => p.id === patient.id);
    const waitMins = Math.max(0, index) * avgServiceMinutes;

    let baseMs = Date.now();
    if (chamberStartTime) {
      const [h, m] = chamberStartTime.split(':').map(Number);
      const chamberDate = new Date();
      chamberDate.setHours(h || 16, m || 0, 0, 0);
      if (patient.appointmentDate !== TODAY_KEY || chamberDate.getTime() > baseMs) {
        baseMs = chamberDate.getTime();
      }
    }

    const projectedDate = new Date(baseMs + waitMins * 60000);
    const clockStr = projectedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return `সম্ভাব্য ডাক: ${clockStr} (~${toBengaliDigits(waitMins)} মিনিট)`;
  }, [avgServiceMinutes, chamberStartTime]);

  const buildPatientNotificationMessage = useCallback((patient, listForDate) => {
    const dateLabel = upcomingSevenDays.find(d => d.isoDate === patient.appointmentDate)?.label || patient.appointmentDate;
    const estCall = getProjectedCallTime(patient, listForDate || patientsByDate[patient.appointmentDate] || []);
    const category = patient.isChildUnder4 ? 'শিশু কোটা' : 'সাধারণ কোটা';

    let msg = whatsappTemplate;
    msg = msg.replace(/{patientName}/g, patient.name);
    msg = msg.replace(/{serialNumber}/g, toBengaliDigits(patient.serialNumber));
    msg = msg.replace(/{category}/g, category);
    msg = msg.replace(/{dateLabel}/g, dateLabel);
    msg = msg.replace(/{appointmentDate}/g, toBengaliDigits(patient.appointmentDate));
    msg = msg.replace(/{estCall}/g, estCall);
    return msg;
  }, [upcomingSevenDays, getProjectedCallTime, patientsByDate, whatsappTemplate]);

  const handleSendWhatsApp = useCallback((patient, listForDate) => {
    if (!patient || !patient.phoneNumber) return;
    const normalizedPhone = normalizeBangladeshPhone(patient.phoneNumber);
    const targetPhone = normalizedPhone || ('880' + parseBengaliDigits(patient.phoneNumber).replace(/[^0-9]/g, '').replace(/^0+/, ''));
    const msg = buildPatientNotificationMessage(patient, listForDate);
    const waUrl = `https://wa.me/${targetPhone}?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, '_blank');
  }, [buildPatientNotificationMessage]);

  const handleRegisterPatient = (e) => {
    e.preventDefault();
    if (!patientName.trim() || isSubmitting) return;

    setIsSubmitting(true);
    const engY = Number(parseBengaliDigits(ageYears)) || 0;
    const engM = Number(parseBengaliDigits(ageMonths)) || 0;
    const engD = Number(parseBengaliDigits(ageDays)) || 0;
    const totalAge = engY + engM / 12 + engD / 365;
    const isChildUnder4 = totalAge < 4.0;
    const targetDate = appointmentDate || TODAY_KEY;

    const targetDatePatients = patientsByDate[targetDate] || [];

    let nextSerial = 0;
    if (isChildUnder4) {
      const existingEvenSerials = targetDatePatients.filter(p => p.isChildUnder4).map(p => p.serialNumber);
      const maxEven = existingEvenSerials.length > 0 ? Math.max(...existingEvenSerials) : 0;
      nextSerial = maxEven >= 2 ? maxEven + 2 : 2;
    } else {
      const existingOddSerials = targetDatePatients.filter(p => !p.isChildUnder4).map(p => p.serialNumber);
      const maxOdd = existingOddSerials.length > 0 ? Math.max(...existingOddSerials) : -1;
      nextSerial = maxOdd >= 1 ? maxOdd + 2 : 1;
    }

    const now = new Date();
    const timeFormatted = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const hasPhone = Boolean(phoneNumber.trim());
    let generatedPatientCode = null;
    let nextDir = patientIdDirectory;

    if (hasPhone) {
      const nextNumber = String(allPatientIdRecords.length + 1).padStart(5, '0');
      generatedPatientCode = customPatientIdInput.trim() || `${patientIdPrefix || 'AMH'}-${nextNumber}`;

      const idRecord = {
        id: `PID-${Date.now()}`,
        patientCode: generatedPatientCode,
        name: patientName.trim(),
        ageYears: engY,
        ageMonths: engM,
        ageDays: engD,
        totalAge,
        isChildUnder4,
        phoneNumber: phoneNumber.trim(),
        bloodGroup: '',
        symptoms: symptoms.trim(),
        createdDate: targetDate,
        lastVisitDate: targetDate,
        registeredAt: timeFormatted,
        registeredTimestamp: getNextLogicalTime(),
        updatedTimestamp: getNextLogicalTime(),
        registeredByName: currentUser?.name || 'স্টাফ'
      };
      nextDir = [idRecord, ...patientIdDirectory.filter(d => d.patientCode !== generatedPatientCode)];
      setPatientIdDirectory(nextDir);
    }

    const regStamp = getNextLogicalTime();
    const newPatient = {
      id: `PAT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      patientCode: generatedPatientCode,
      serialNumber: nextSerial,
      name: patientName.trim(),
      ageYears: engY,
      ageMonths: engM,
      ageDays: engD,
      totalAge,
      isChildUnder4,
      appointmentDate: targetDate,
      phoneNumber: phoneNumber.trim(),
      symptoms: symptoms.trim(),
      status: 'WAITING',
      registeredAt: timeFormatted,
      registeredTimestamp: regStamp,
      updatedTimestamp: regStamp,
      registeredByName: currentUser?.name || 'স্টাফ'
    };

    const updatedForDate = [...targetDatePatients, newPatient];
    const updatedMap = { ...patientsByDate, [targetDate]: updatedForDate };
    setPatientsByDate(updatedMap);
    broadcastFullState(
      updatedMap,
      teamMembers,
      chamberStartTime,
      avgServiceMinutes,
      whatsappTemplate,
      nextDir,
      undefined,
      undefined,
      patientIdPrefix
    );

    setPatientName('');
    setPhoneNumber('');
    setSymptoms('');
    setAgeDays('০');
    setCustomPatientIdInput('');
    setIsSubmitting(false);
    setSyncToast(`✓ টোকেন #${toBengaliDigits(nextSerial)} (${newPatient.name}) এর সিরিয়াল নিশ্চিত হয়েছে!`);
    setTimeout(() => setSyncToast(''), 4000);
  };

  const handleCallNextPatient = () => {
    const listForSelectedDate = patientsByDate[queueSelectedDate] || [];
    const waitingPatients = listForSelectedDate.filter(p => p.status === 'WAITING');
    if (waitingPatients.length === 0) return;

    const sortedWaiting = [...waitingPatients].sort((a, b) => a.serialNumber - b.serialNumber);
    const nextPatient = sortedWaiting[0];
    const baseStamp = getNextLogicalTime();

    const updated = listForSelectedDate.map((p) => {
      if (p.id === nextPatient.id) {
        const prevTs = Number(p.updatedTimestamp || p.completedTimestamp || p.calledTimestamp || p.registeredTimestamp || 0);
        const nextTs = Math.max(baseStamp, prevTs + 1);
        logicalClockRef.current = Math.max(logicalClockRef.current, nextTs);
        return { ...p, status: 'CALLED', calledTimestamp: nextTs, updatedTimestamp: nextTs };
      }
      return p;
    });
    updateDatePatientsList(queueSelectedDate, updated);
  };

  const handleCompleteAndCallNext = () => {
    const listForSelectedDate = patientsByDate[queueSelectedDate] || [];
    const waitingPatients = listForSelectedDate.filter(p => p.status === 'WAITING');
    const calledPatients = listForSelectedDate.filter(p => p.status === 'CALLED');

    if (waitingPatients.length === 0 && calledPatients.length === 0) return;

    let nextPatient = null;
    if (waitingPatients.length > 0) {
      const sortedWaiting = [...waitingPatients].sort((a, b) => a.serialNumber - b.serialNumber);
      nextPatient = sortedWaiting[0];
    }
    const baseStamp = getNextLogicalTime();

    const updated = listForSelectedDate.map((p) => {
      const prevTs = Number(p.updatedTimestamp || p.completedTimestamp || p.calledTimestamp || p.registeredTimestamp || 0);
      const nextTs = Math.max(baseStamp, prevTs + 1);
      if (p.status === 'CALLED') {
        logicalClockRef.current = Math.max(logicalClockRef.current, nextTs);
        return { ...p, status: 'COMPLETED', completedTimestamp: nextTs, updatedTimestamp: nextTs };
      }
      if (nextPatient && p.id === nextPatient.id) {
        logicalClockRef.current = Math.max(logicalClockRef.current, nextTs);
        return { ...p, status: 'CALLED', calledTimestamp: nextTs, updatedTimestamp: nextTs };
      }
      return p;
    });

    updateDatePatientsList(queueSelectedDate, updated);
  };

  const handleUpdateStatus = (patientId, newStatus) => {
    const listForSelectedDate = patientsByDate[queueSelectedDate] || [];
    const baseStamp = getNextLogicalTime();
    const updated = listForSelectedDate.map((p) => {
      if (p.id === patientId) {
        const prevTs = Number(p.updatedTimestamp || p.completedTimestamp || p.calledTimestamp || p.registeredTimestamp || 0);
        const nextTs = Math.max(baseStamp, prevTs + 1);
        logicalClockRef.current = Math.max(logicalClockRef.current, nextTs);
        return { ...p, status: newStatus, updatedTimestamp: nextTs };
      }
      return p;
    });
    updateDatePatientsList(queueSelectedDate, updated);
  };

  const activeQueuePatients = useMemo(() => {
    const sourceList = patientsByDate[queueSelectedDate] || [];
    let result = [...sourceList];

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(
        p => p.name.toLowerCase().includes(q) || String(p.serialNumber).includes(q) || (p.phoneNumber && p.phoneNumber.includes(q))
      );
    }

    if (filterStatus === 'CHILD') result = result.filter(p => p.isChildUnder4);
    else if (filterStatus === 'GENERAL') result = result.filter(p => !p.isChildUnder4);
    else if (filterStatus === 'WAITING') result = result.filter(p => p.status === 'WAITING');
    else if (filterStatus === 'CALLED') result = result.filter(p => p.status === 'CALLED');
    else if (filterStatus === 'COMPLETED') result = result.filter(p => p.status === 'COMPLETED');

    result.sort((a, b) => a.serialNumber - b.serialNumber);
    return result;
  }, [patientsByDate, queueSelectedDate, filterStatus, searchQuery]);

  const reportDatePatients = useMemo(() => {
    return patientsByDate[reportSelectedDate] || [];
  }, [patientsByDate, reportSelectedDate]);

  const allPatientIdRecords = useMemo(() => {
    const mapByCode = new Map();
    patientIdDirectory.forEach(entry => {
      const code = entry.patientCode || entry.id;
      mapByCode.set(code, {
        ...entry,
        patientCode: code
      });
    });
    Object.entries(patientsByDate).forEach(([dateKey, list]) => {
      if (!Array.isArray(list)) return;
      list.forEach((p) => {
        if (!p.patientCode) return;
        const existing = mapByCode.get(p.patientCode);
        mapByCode.set(p.patientCode, {
          ...existing,
          ...p,
          patientCode: p.patientCode,
          lastVisitDate: dateKey,
          lastSerialNumber: p.serialNumber
        });
      });
    });
    let combined = Array.from(mapByCode.values());
    if (patientIdSearch.trim()) {
      const q = patientIdSearch.trim().toLowerCase();
      combined = combined.filter(
        item => (item.patientCode && item.patientCode.toLowerCase().includes(q)) ||
                (item.name && item.name.toLowerCase().includes(q)) ||
                (item.phoneNumber && item.phoneNumber.toLowerCase().includes(q)) ||
                (item.bloodGroup && item.bloodGroup.toLowerCase().includes(q))
      );
    }
    return combined.sort((a, b) => (b.registeredTimestamp || 0) - (a.registeredTimestamp || 0));
  }, [patientsByDate, patientIdDirectory, patientIdSearch]);

  const todayPatientsList = patientsByDate[TODAY_KEY] || [];
  const selectedDateAllList = patientsByDate[queueSelectedDate] || [];
  const selectedDateWaitingCount = selectedDateAllList.filter(p => p.status === 'WAITING').length;
  const selectedDateCalledCount = selectedDateAllList.filter(p => p.status === 'CALLED').length;

  const todayWaitingCount = todayPatientsList.filter(p => p.status === 'WAITING').length;
  const todayCalledCount = todayPatientsList.filter(p => p.status === 'CALLED').length;
  const activeLiveQueueCount = (queueSelectedDate && queueSelectedDate !== TODAY_KEY)
    ? (selectedDateCalledCount + selectedDateWaitingCount)
    : (todayCalledCount + todayWaitingCount);

  const handleCopyShareLink = async () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
    const url = `${origin}${pathname}?room=${syncChannelId}`;
    const success = await safeCopyToClipboard(url);
    if (success) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleDobChange = (e) => {
    const dobVal = e.target.value;
    setIdFormDob(dobVal);
    if (dobVal) {
      const computed = calculateAgeFromDob(dobVal);
      if (computed) {
        setIdFormAgeYears(toBengaliDigits(computed.years));
        setIdFormAgeMonths(toBengaliDigits(computed.months));
        setIdFormAgeDays(toBengaliDigits(computed.days));
      }
    }
  };

  const handleCreatePatientIdRecord = (e) => {
    e.preventDefault();
    if (!idFormName.trim() || !idFormPhone.trim()) return;

    const dobAge = idFormDob ? calculateAgeFromDob(idFormDob) : null;
    const engY = dobAge ? dobAge.years : (Number(parseBengaliDigits(idFormAgeYears)) || 0);
    const engM = dobAge ? dobAge.months : (Number(parseBengaliDigits(idFormAgeMonths)) || 0);
    const engD = dobAge ? dobAge.days : (Number(parseBengaliDigits(idFormAgeDays)) || 0);
    const totalAge = engY + engM / 12 + engD / 365;
    const isChildUnder4 = totalAge < 4.0;
    const nextNumber = String(allPatientIdRecords.length + 1).padStart(5, '0');
    const newCode = customPatientIdInput.trim() || `${patientIdPrefix || 'AMH'}-${nextNumber}`;
    const now = new Date();
    const regDate = idFormRegDate || TODAY_KEY;
    const record = {
      id: `PID-${Date.now()}`,
      patientCode: newCode,
      name: idFormName.trim(),
      dob: idFormDob || '',
      ageYears: engY,
      ageMonths: engM,
      ageDays: engD,
      totalAge,
      isChildUnder4,
      phoneNumber: idFormPhone.trim(),
      bloodGroup: idFormBloodGroup.trim(),
      symptoms: idFormNotes.trim(),
      createdDate: regDate,
      lastVisitDate: regDate,
      registeredAt: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      registeredTimestamp: getNextLogicalTime(),
      updatedTimestamp: getNextLogicalTime(),
      registeredByName: currentUser?.name || 'স্টাফ'
    };
    const nextDir = [record, ...patientIdDirectory];
    setPatientIdDirectory(nextDir);
    broadcastFullState(patientsByDate, teamMembers, chamberStartTime, avgServiceMinutes, whatsappTemplate, nextDir, undefined, undefined, patientIdPrefix);
    setIdFormName('');
    setIdFormPhone('');
    setIdFormDob('');
    setIdFormRegDate(TODAY_KEY);
    setIdFormBloodGroup('');
    setIdFormNotes('');
    setIdFormAgeYears('২৫');
    setIdFormAgeMonths('০');
    setIdFormAgeDays('০');
    setCustomPatientIdInput('');
    setSelectedIdCardPatient(record);
  };

  const handleQuickAddSerialFromId = (record) => {
    const targetDate = TODAY_KEY;
    const targetDatePatients = patientsByDate[targetDate] || [];
    const isChildUnder4 = Boolean(record.isChildUnder4);
    let nextSerial = 0;
    if (isChildUnder4) {
      const existingEvenSerials = targetDatePatients.filter(p => p.isChildUnder4).map(p => p.serialNumber);
      const maxEven = existingEvenSerials.length > 0 ? Math.max(...existingEvenSerials) : 0;
      nextSerial = maxEven >= 2 ? maxEven + 2 : 2;
    } else {
      const existingOddSerials = targetDatePatients.filter(p => !p.isChildUnder4).map(p => p.serialNumber);
      const maxOdd = existingOddSerials.length > 0 ? Math.max(...existingOddSerials) : -1;
      nextSerial = maxOdd >= 1 ? maxOdd + 2 : 1;
    }
    const now = new Date();
    const newPatient = {
      id: `PAT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      patientCode: record.patientCode,
      serialNumber: nextSerial,
      name: record.name,
      ageYears: record.ageYears || 0,
      ageMonths: record.ageMonths || 0,
      ageDays: record.ageDays || 0,
      totalAge: record.totalAge || 0,
      isChildUnder4,
      appointmentDate: targetDate,
      phoneNumber: record.phoneNumber || '',
      symptoms: record.symptoms || '',
      status: 'WAITING',
      registeredAt: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      registeredTimestamp: getNextLogicalTime(),
      updatedTimestamp: getNextLogicalTime(),
      registeredByName: currentUser?.name || 'স্টাফ'
    };
    updateDatePatientsList(targetDate, [...targetDatePatients, newPatient]);
    setQuickSerialToast(`${record.name} (${record.patientCode})-কে আজকের সিরিয়াল #${toBengaliDigits(nextSerial)}-এ যুক্ত করা হয়েছে!`);
    setTimeout(() => setQuickSerialToast(''), 3500);
  };

  const patientIdFileInputRef = useRef(null);

  const handleOpenEditPatientId = (rec) => {
    setEditingPatientIdRecord(rec);
    setEditPidName(rec.name || '');
    setEditPidDob(rec.dob || '');
    setEditPidAgeYears(toBengaliDigits(rec.ageYears ?? ''));
    setEditPidAgeMonths(toBengaliDigits(rec.ageMonths ?? ''));
    setEditPidAgeDays(toBengaliDigits(rec.ageDays ?? ''));
    setEditPidPhone(rec.phoneNumber || '');
    setEditPidBloodGroup(rec.bloodGroup || '');
    setEditPidNotes(rec.symptoms || '');
  };

  const handleEditPidDobChange = (e) => {
    const val = e.target.value;
    setEditPidDob(val);
    if (val) {
      const computed = calculateAgeFromDob(val);
      if (computed) {
        setEditPidAgeYears(toBengaliDigits(computed.years));
        setEditPidAgeMonths(toBengaliDigits(computed.months));
        setEditPidAgeDays(toBengaliDigits(computed.days));
      }
    }
  };

  const handleSaveEditedPatientId = (e) => {
    e.preventDefault();
    if (!editingPatientIdRecord || !editPidName.trim() || !editPidPhone.trim()) return;

    const dobAge = editPidDob ? calculateAgeFromDob(editPidDob) : null;
    const engY = dobAge ? dobAge.years : (Number(parseBengaliDigits(editPidAgeYears)) || 0);
    const engM = dobAge ? dobAge.months : (Number(parseBengaliDigits(editPidAgeMonths)) || 0);
    const engD = dobAge ? dobAge.days : (Number(parseBengaliDigits(editPidAgeDays)) || 0);
    const totalAge = engY + engM / 12 + engD / 365;
    const isChildUnder4 = totalAge < 4.0;

    const editStamp = getNextLogicalTime();
    const updatedRecord = {
      ...editingPatientIdRecord,
      name: editPidName.trim(),
      dob: editPidDob || '',
      ageYears: engY,
      ageMonths: engM,
      ageDays: engD,
      totalAge,
      isChildUnder4,
      phoneNumber: editPidPhone.trim(),
      bloodGroup: editPidBloodGroup.trim(),
      symptoms: editPidNotes.trim(),
      updatedTimestamp: editStamp
    };

    const nextDir = patientIdDirectory.map(item =>
      (item.patientCode === editingPatientIdRecord.patientCode || item.id === editingPatientIdRecord.id)
        ? updatedRecord
        : item
    );
    const existsInDir = nextDir.some(item => item.patientCode === editingPatientIdRecord.patientCode);
    const finalDir = existsInDir ? nextDir : [updatedRecord, ...nextDir];

    setPatientIdDirectory(finalDir);

    const updatedPatientsByDate = {};
    Object.entries(patientsByDate).forEach(([dateKey, list]) => {
      if (Array.isArray(list)) {
        updatedPatientsByDate[dateKey] = list.map(p =>
          p.patientCode === editingPatientIdRecord.patientCode
            ? {
                ...p,
                name: updatedRecord.name,
                ageYears: updatedRecord.ageYears,
                ageMonths: updatedRecord.ageMonths,
                ageDays: updatedRecord.ageDays,
                totalAge: updatedRecord.totalAge,
                isChildUnder4: updatedRecord.isChildUnder4,
                phoneNumber: updatedRecord.phoneNumber,
                symptoms: updatedRecord.symptoms
              }
            : p
        );
      } else {
        updatedPatientsByDate[dateKey] = list;
      }
    });
    setPatientsByDate(updatedPatientsByDate);

    broadcastFullState(
      updatedPatientsByDate,
      teamMembers,
      chamberStartTime,
      avgServiceMinutes,
      whatsappTemplate,
      finalDir,
      undefined,
      undefined,
      patientIdPrefix
    );

    setEditingPatientIdRecord(null);
    setPatientIdImportToast(`✓ Patient ID (${editingPatientIdRecord.patientCode}) তথ্য আপডেট হয়েছে!`);
    setTimeout(() => setPatientIdImportToast(''), 3500);
  };

  const handleTriggerPatientIdImport = () => {
    if (patientIdFileInputRef.current) {
      patientIdFileInputRef.current.value = '';
      patientIdFileInputRef.current.click();
    }
  };

  const handleExportPatientIdsCsv = () => {
    if (allPatientIdRecords.length === 0) {
      setPatientIdImportToast('⚠️ কোনো Patient ID রেকর্ড নেই।');
      setTimeout(() => setPatientIdImportToast(''), 3500);
      return;
    }
    const headers = ['Patient ID', 'রোগীর নাম', 'বয়স (বছর)', 'বয়স (মাস)', 'বয়স (দিন)', 'জন্ম তারিখ', 'মোবাইল নম্বর', 'রক্তের গ্রুপ', 'নোট', 'নিবন্ধন তারিখ'];
    const escapeCsv = (val) => {
      const str = String(val === undefined || val === null ? '' : val);
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = allPatientIdRecords.map(p => [
      escapeCsv(p.patientCode || p.id),
      escapeCsv(p.name || ''),
      escapeCsv(p.ageYears || 0),
      escapeCsv(p.ageMonths || 0),
      escapeCsv(p.ageDays || 0),
      escapeCsv(p.dob || ''),
      escapeCsv(p.phoneNumber || ''),
      escapeCsv(p.bloodGroup || ''),
      escapeCsv(p.symptoms || ''),
      escapeCsv(p.createdDate || TODAY_KEY)
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `AMH_Patient_IDs_${TODAY_KEY}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPatientIdsJson = () => {
    if (allPatientIdRecords.length === 0) {
      setPatientIdImportToast('⚠️ কোনো Patient ID রেকর্ড নেই।');
      setTimeout(() => setPatientIdImportToast(''), 3500);
      return;
    }
    const dataToExport = {
      app: 'Ansari Medical Hall (AMH V4.0)',
      exportType: 'Patient_ID_Directory',
      exportDate: new Date().toISOString(),
      patientIdPrefix,
      totalRecords: allPatientIdRecords.length,
      records: allPatientIdRecords
    };
    const jsonStr = JSON.stringify(dataToExport, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `AMH_Patient_IDs_Backup_${TODAY_KEY}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleProcessImportedFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result;
        if (!text || typeof text !== 'string') return;

        let parsedRecords = [];

        if (file.name.endsWith('.json') || text.trim().startsWith('{') || text.trim().startsWith('[')) {
          const parsed = JSON.parse(text);
          if (Array.isArray(parsed)) {
            parsedRecords = parsed;
          } else if (parsed && Array.isArray(parsed.records)) {
            parsedRecords = parsed.records;
            if (parsed.patientIdPrefix && !patientIdPrefix) {
              setPatientIdPrefix(parsed.patientIdPrefix);
            }
          } else {
            throw new Error('অবৈধ JSON ফাইল।');
          }
        } else {
          const lines = text.split(/\r?\n/).filter(line => line.trim().length > 0);
          if (lines.length < 2) throw new Error('CSV ফাইলে ডেটা পাওয়া যায়নি।');
          const parseCsvLine = (line) => {
            const values = [];
            let inQuotes = false;
            let current = '';
            for (let i = 0; i < line.length; i++) {
              const char = line[i];
              if (char === '"') {
                if (inQuotes && line[i + 1] === '"') {
                  current += '"';
                  i++;
                } else {
                  inQuotes = !inQuotes;
                }
              } else if (char === ',' && !inQuotes) {
                values.push(current.trim());
                current = '';
              } else {
                current += char;
              }
            }
            values.push(current.trim());
            return values;
          };

          const rows = lines.slice(1).map(parseCsvLine);
          parsedRecords = rows.map((cols, idx) => {
            const code = cols[0] || `${patientIdPrefix || 'AMH'}-${String(idx + 1).padStart(5, '0')}`;
            const name = cols[1] || '';
            const y = Number(parseBengaliDigits(cols[2])) || 0;
            const m = Number(parseBengaliDigits(cols[3])) || 0;
            const d = Number(parseBengaliDigits(cols[4])) || 0;
            const dob = cols[5] || '';
            const phone = cols[6] || '';
            const bg = cols[7] || '';
            const sym = cols[8] || '';
            const regDate = cols[9] || TODAY_KEY;
            const totalAge = y + m / 12 + d / 365;

            return {
              id: `PID-IMP-${Date.now()}-${idx}`,
              patientCode: code,
              name,
              dob,
              ageYears: y,
              ageMonths: m,
              ageDays: d,
              totalAge,
              isChildUnder4: totalAge < 4.0,
              phoneNumber: phone,
              bloodGroup: bg,
              symptoms: sym,
              createdDate: regDate,
              lastVisitDate: regDate,
              registeredAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              registeredTimestamp: Date.now(),
              registeredByName: currentUser?.name || 'ইমপোর্ট'
            };
          }).filter(p => p.name || p.phoneNumber);
        }

        const existingMap = new Map();
        patientIdDirectory.forEach(rec => {
          if (rec.patientCode) existingMap.set(rec.patientCode, rec);
        });

        let newCount = 0;
        let updateCount = 0;

        parsedRecords.forEach(rec => {
          const code = rec.patientCode;
          if (code && existingMap.has(code)) {
            existingMap.set(code, { ...existingMap.get(code), ...rec });
            updateCount++;
          } else if (code) {
            existingMap.set(code, rec);
            newCount++;
          }
        });

        const updatedDir = Array.from(existingMap.values());
        setPatientIdDirectory(updatedDir);

        broadcastFullState(
          patientsByDate,
          teamMembers,
          chamberStartTime,
          avgServiceMinutes,
          whatsappTemplate,
          updatedDir,
          undefined,
          undefined,
          patientIdPrefix
        );

        setPatientIdImportToast(`✓ সফলভাবে ${toBengaliDigits(newCount)}টি নতুন ও ${toBengaliDigits(updateCount)}টি পূর্বের Patient ID সিঙ্ক হয়েছে!`);
        setTimeout(() => setPatientIdImportToast(''), 4500);
      } catch (err) {
        setPatientIdImportToast(`⚠️ ফাইল ইমপোর্টে ত্রুটি: ${err.message}`);
        setTimeout(() => setPatientIdImportToast(''), 4000);
      }
    };
    reader.readAsText(file);
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl p-6 sm:p-8 space-y-6 border border-slate-700">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 bg-emerald-100 text-emerald-800 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
              <Lock className="w-7 h-7" />
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">{t.clinicName}</h1>
            <p className="text-xs font-semibold text-slate-500">স্টাফ ও অ্যাডমিন লগইন পোর্টাল</p>
          </div>

          <form onSubmit={handleDeviceLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">স্টাফ নির্বাচন করুন:</label>
              <select
                value={loginUserId}
                onChange={(e) => setLoginUserId(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
              >
                {teamMembers.map(m => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.isAdmin ? '★ অ্যাডমিন' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">পাসওয়ার্ড / পিন কোড:</label>
              <input
                type="password"
                required
                autoFocus
                placeholder="পাসওয়ার্ড / পিন কোড লিখুন"
                value={loginPassword}
                onChange={(e) => {
                  setLoginPassword(e.target.value);
                  setLoginError('');
                }}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
              />
            </div>

            {loginError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl shadow-md transition text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              <span>লগইন করুন</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div
      onClickCapture={handlePageInspectClick}
      onMouseMoveCapture={handlePageInspectMove}
      className={`${themeStyles.wrapper} flex flex-col font-sans pb-24 sm:pb-20 transition-colors duration-300 ${
        selectAndAskMode ? 'cursor-crosshair ring-4 ring-amber-400 select-none' : ''
      }`}
    >
      {syncToast && (
        <div data-select-ask-ignore="true" className="bg-emerald-600 text-white px-4 py-2 text-xs font-black text-center shadow-lg sticky top-0 z-50 animate-fadeIn flex items-center justify-center gap-2">
          <CheckCircle className="w-4 h-4" />
          <span>{syncToast}</span>
        </div>
      )}

      {/* Select & Ask Active Inspector Banner */}
      {selectAndAskMode && (
        <div
          data-select-ask-ignore="true"
          className="bg-amber-400 text-slate-950 px-3.5 py-2.5 text-xs font-black flex items-center justify-between shadow-xl z-50 sticky top-0 border-b border-amber-600 animate-fadeIn"
        >
          <div className="flex items-center gap-2 flex-wrap">
            <span className="flex items-center gap-1.5 bg-slate-950 text-amber-300 px-2.5 py-1 rounded-full text-[11px] shadow-xs">
              <MousePointerClick className="w-3.5 h-3.5 animate-bounce" />
              Select &amp; Ask {selectedElementsList.length > 0 ? `(${toBengaliDigits(selectedElementsList.length)}টি উপাদান নির্বাচিত)` : 'মোড সক্রিয়'}
            </span>

            {isCtrlMultiMode && (
              <span className="bg-rose-600 text-white font-mono px-2 py-0.5 rounded text-[10px] font-bold animate-pulse">
                Ctrl মোড চালু
              </span>
            )}

            <span className="font-bold text-slate-900 hidden md:inline">
              {selectedElementsList.length > 0
                ? 'Ctrl চেপে আরও উপাদান যোগ করুন, অথবা [সম্পন্ন করুন] চাপুন।'
                : 'যেকোনো উপাদানে ক্লিক করুন। একাধিক উপাদান সিলেক্ট করতে Ctrl চেপে ক্লিক করুন।'}
            </span>

            {hoveredElementInfo && (
              <span className="bg-slate-950/90 text-amber-300 px-2.5 py-0.5 rounded-lg text-[11px] font-bold border border-amber-300/40 truncate max-w-xs shadow-xs">
                🎯 {hoveredElementInfo.role} — "{hoveredElementInfo.text.slice(0, 25)}..."
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {selectedElementsList.length > 0 ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedElementInfo(selectedElementsList[0]);
                    setSelectAndAskMode(false);
                    setHoverHighlightRect(null);
                    setHoveredElementInfo(null);
                  }}
                  className="px-3 py-1 bg-slate-950 hover:bg-slate-900 text-amber-300 rounded-lg text-[11px] font-black cursor-pointer transition shadow-md border border-amber-400 flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>সম্পন্ন করুন ({toBengaliDigits(selectedElementsList.length)})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedElementsList([])}
                  className="px-2 py-1 bg-black/20 hover:bg-black/30 text-slate-950 rounded-lg text-[11px] font-bold cursor-pointer transition"
                  title="নির্বাচিত তালিকা খালি করুন"
                >
                  রিসেট
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const generalInfo = {
                    tag: 'general',
                    role: 'সাধারণ প্রম্পট',
                    section: `${activeTab} প্যানেল`,
                    text: `${activeTab} প্যানেলের সার্বিক বিষয়`
                  };
                  setSelectedElementsList([generalInfo]);
                  setSelectedElementInfo(generalInfo);
                  setSelectAndAskMode(false);
                  setHoverHighlightRect(null);
                  setHoveredElementInfo(null);
                }}
                className="px-2.5 py-1 bg-white/80 hover:bg-white text-slate-950 rounded-lg text-[11px] font-bold cursor-pointer transition shadow-xs"
              >
                সরাসরি লিখুন
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setSelectAndAskMode(false);
                setSelectedElementsList([]);
                setHoverHighlightRect(null);
                setHoveredElementInfo(null);
              }}
              className="px-2.5 py-1 bg-slate-950 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold cursor-pointer shadow-xs transition"
            >
              বাতিল (Esc)
            </button>
          </div>
        </div>
      )}

      {/* Live Multiple Selected Elements Outline and Number Badges */}
      {selectAndAskMode &&
        selectedElementsList.map((item, idx) => (
          <div
            key={item.id || idx}
            data-select-ask-ignore="true"
            style={{
              position: 'absolute',
              top: item.rect?.top || 0,
              left: item.rect?.left || 0,
              width: item.rect?.width || 0,
              height: item.rect?.height || 0,
              pointerEvents: 'none',
              border: '2px solid #f59e0b',
              boxShadow: '0 0 0 2px rgba(245, 158, 11, 0.5), inset 0 0 12px rgba(245, 158, 11, 0.25)',
              backgroundColor: 'rgba(245, 158, 11, 0.15)',
              borderRadius: '8px',
              zIndex: 48
            }}
          >
            <div className="absolute -top-3.5 -left-2 bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-black text-[11px] w-6 h-6 rounded-full flex items-center justify-center shadow-lg border-2 border-white">
              {toBengaliDigits(idx + 1)}
            </div>
          </div>
        ))}

      {/* Live Hover Outline on targeted elements */}
      {selectAndAskMode && hoverHighlightRect && (
        <div
          data-select-ask-ignore="true"
          style={{
            position: 'absolute',
            top: hoverHighlightRect.top,
            left: hoverHighlightRect.left,
            width: hoverHighlightRect.width,
            height: hoverHighlightRect.height,
            pointerEvents: 'none',
            border: '2px dashed #b45309',
            boxShadow: '0 0 0 2px rgba(245, 158, 11, 0.5), inset 0 0 10px rgba(245, 158, 11, 0.25)',
            backgroundColor: 'rgba(245, 158, 11, 0.15)',
            borderRadius: '8px',
            zIndex: 49,
            transition: 'all 0.04s ease-out'
          }}
        />
      )}

      {/* Header bar */}
      <header className={`${themeStyles.header} transition-colors duration-300`}>
        <div className={`max-w-7xl mx-auto px-4 transition-all duration-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 ${
          isHeaderMinimized ? 'py-1.5 sm:py-2' : 'py-2.5 sm:py-3'
        }`}>
          <div className="flex items-center gap-3 w-full sm:w-auto">
            {isHeaderMinimized ? (
              <div className="w-full sm:w-auto bg-white/10 text-white backdrop-blur-md border border-white/20 rounded-xl px-3 py-1 shadow-sm transition-all duration-300 flex items-center justify-between sm:justify-start gap-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black tracking-tight text-white">{t.clinicName}</span>
                  <span className="text-xs font-medium hidden sm:inline text-emerald-300/90">• {toBengaliDigits(new Date().getDate())} {new Date().toLocaleDateString('bn-BD', { month: 'short', year: 'numeric' })}</span>
                </div>
              </div>
            ) : (
              <div className="w-full sm:w-auto bg-emerald-900/60 text-white border-white/20 backdrop-blur-xl border rounded-2xl sm:rounded-3xl px-4 sm:px-5 py-3 sm:py-2.5 shadow-xl shadow-black/25 ring-1 ring-white/15 transition-all duration-300">
                <div className="space-y-1 text-center sm:text-left">
                  <h1 className="text-2xl sm:text-2xl lg:text-3xl font-black tracking-tight text-white drop-shadow-md">
                    {t.clinicName}
                  </h1>
                  <p className="text-xs sm:text-sm font-bold tracking-wide flex items-center justify-center sm:justify-start gap-1.5 opacity-95 text-emerald-200">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-xs shadow-emerald-400"></span>
                    <span>{toBengaliDigits(new Date().getDate())} {new Date().toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' })}</span>
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 sm:gap-2.5 w-full sm:w-auto" data-select-ask-ignore="true">
            {/* Select & Ask বাটন */}
            <div className="relative">
              <div className="flex items-center rounded-xl bg-white/10 p-0.5 border border-white/20 shadow-xs">
                <button
                  type="button"
                  onClick={() => {
                    setSelectAndAskMode(prev => !prev);
                    setHeaderAskMenuOpen(false);
                    setHoverHighlightRect(null);
                    setHoveredElementInfo(null);
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 sm:py-2 rounded-lg text-xs font-bold cursor-pointer transition ${
                    selectAndAskMode
                      ? 'bg-amber-400 text-slate-950 font-black shadow-md ring-2 ring-amber-300 animate-pulse'
                      : 'hover:bg-white/15 text-white'
                  }`}
                  title={selectAndAskMode ? "উপাদান নির্বাচন মোড বন্ধ করুন" : "Select & Ask (Alt+S) — যেকোনো অংশে ক্লিক করে সিলেক্ট করুন"}
                >
                  <MousePointerClick className={`w-3.5 h-3.5 ${selectAndAskMode ? 'animate-bounce text-slate-950' : 'text-amber-300'}`} />
                  <span className="hidden sm:inline">Select &amp; Ask</span>
                  {selectAndAskMode && (
                    <span className="w-2 h-2 rounded-full bg-rose-600 animate-ping"></span>
                  )}
                </button>
                
                <button
                  type="button"
                  onClick={() => setHeaderAskMenuOpen(!headerAskMenuOpen)}
                  className={`px-1 py-1.5 sm:py-2 rounded-lg transition cursor-pointer text-white ${headerAskMenuOpen ? 'bg-white/25' : 'hover:bg-white/15'}`}
                  title="Select &amp; Ask কুইক মেনু"
                >
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${headerAskMenuOpen ? 'rotate-180' : ''}`} />
                </button>
              </div>

              {/* Quick Menu Dropdown */}
              {headerAskMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl p-2.5 shadow-2xl z-50 border border-slate-700 bg-slate-900 text-white backdrop-blur-md animate-fadeIn text-xs space-y-2">
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-700">
                    <div className="flex items-center gap-1.5 font-black text-amber-400">
                      <MousePointerClick className="w-3.5 h-3.5" />
                      <span>Select &amp; Ask কুইক মেনু</span>
                    </div>
                    <button type="button" onClick={() => setHeaderAskMenuOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">✕</button>
                  </div>

                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectAndAskMode(true);
                        setHeaderAskMenuOpen(false);
                        setHoverHighlightRect(null);
                        setHoveredElementInfo(null);
                      }}
                      className="w-full text-left p-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 flex items-center justify-between transition cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-base">🎯</span>
                        <div>
                          <div className="font-bold text-amber-300">উপাদান নির্বাচন মোড</div>
                          <div className="text-[10px] text-slate-300">যেকোনো বাটন বা লেখায় ক্লিক করুন</div>
                        </div>
                      </div>
                      <span className="text-[9px] bg-slate-800 text-amber-400 font-mono px-1.5 py-0.5 rounded">Alt+S</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const generalInfo = {
                          tag: 'general',
                          role: 'সাধারণ প্রম্পট',
                          section: `${activeTab} প্যানেল`,
                          text: `${activeTab} প্যানেলের সার্বিক ফিচার ও ডিজাইন`
                        };
                        setSelectedElementsList([generalInfo]);
                        setSelectedElementInfo(generalInfo);
                        setHeaderAskMenuOpen(false);
                        setSelectAndAskMode(false);
                      }}
                      className="w-full text-left p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center gap-2 transition cursor-pointer"
                    >
                      <span className="text-base">✍️</span>
                      <div>
                        <div className="font-bold text-slate-200">সরাসরি প্রম্পট লিখুন</div>
                        <div className="text-[10px] text-slate-400">সিলেক্ট না করে সাধারণ নির্দেশ দিন</div>
                      </div>
                    </button>
                  </div>

                  {promptHistory.length > 0 && (
                    <div className="pt-1.5 border-t border-slate-800 space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                        <span>🕒 সাম্প্রতিক নির্দেশাবলী:</span>
                        <button
                          type="button"
                          onClick={() => {
                            setPromptHistory([]);
                            try { localStorage.removeItem('amh_select_ask_history'); } catch {}
                          }}
                          className="hover:text-rose-400 cursor-pointer"
                        >
                          ক্লিয়ার
                        </button>
                      </div>
                      <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                        {promptHistory.slice(0, 4).map((hist) => (
                          <div
                            key={hist.id}
                            onClick={async () => {
                              await safeCopyToClipboard(hist.formatted);
                              setCopiedPrompt(true);
                              setTimeout(() => setCopiedPrompt(false), 1500);
                            }}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-900/40 border border-slate-700 cursor-pointer transition flex items-center justify-between text-[11px]"
                            title="ক্লিক করে আবার কপি করুন"
                          >
                            <div className="truncate mr-2">
                              <span className="text-amber-400 font-semibold block truncate">"{hist.target}"</span>
                              <span className="text-slate-400 block text-[9px] truncate">{hist.instruction}</span>
                            </div>
                            <Copy className="w-3 h-3 text-slate-400 shrink-0" />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              onClick={handleManualSyncRefresh}
              className={`flex items-center gap-1.5 p-2 sm:px-2.5 sm:py-2 rounded-xl border text-[11px] font-bold cursor-pointer transition shadow-xs ${
                syncStatus === 'syncing' ? 'bg-emerald-800 text-emerald-200 border-emerald-400/50' : 'bg-emerald-900/90 text-emerald-200 border-emerald-500/50 hover:bg-emerald-800'
              }`}
              title="লাইভ সিঙ্ক রিফ্রেশ"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-300 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              <span className={`w-2 h-2 rounded-full ${syncStatus === 'syncing' ? 'bg-amber-400 animate-ping' : 'bg-emerald-400'}`}></span>
            </button>

            <div className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs bg-black/20 border-white/20 text-white">
              <span className={`w-2 h-2 rounded-full ${currentUser?.isAdmin ? 'bg-rose-400' : 'bg-emerald-400'}`}></span>
              <span className="font-bold truncate max-w-[100px] sm:max-w-none">{currentUser?.name}</span>
            </div>

            <button
              onClick={() => setIsAuthenticated(false)}
              className="p-1.5 sm:p-2 text-xs font-bold rounded-xl bg-rose-600/30 hover:bg-rose-600/50 text-rose-200 border border-rose-400/30 transition cursor-pointer flex items-center justify-center shrink-0"
              title="লগআউট"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={toggleHeaderMinimize}
              className={`p-1.5 sm:p-2 rounded-xl border transition cursor-pointer flex items-center justify-center shrink-0 shadow-xs ${
                isHeaderMinimized
                  ? 'bg-amber-400 text-slate-950 border-amber-300 font-black shadow-md ring-2 ring-amber-300/50'
                  : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
              }`}
              title={isHeaderMinimized ? "হেডার প্রসারিত করুন" : "হেডার মিনিমাইজ করুন"}
            >
              {isHeaderMinimized ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Panel Menu Bar (Compact Dropdown Selector in Header) */}
        <div className="max-w-7xl mx-auto px-3 sm:px-4 pt-1.5 pb-2">
          <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-xl p-2 shadow-md transition-all duration-300 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[11px] text-white/90 font-bold">বর্তমান প্যানেল:</span>
              
              <div className="relative inline-block">
                <select
                  value={activeTab}
                  onChange={(e) => setActiveTab(e.target.value)}
                  className="text-xs font-black py-1 pl-2.5 pr-7 rounded-xl border cursor-pointer appearance-none transition bg-white text-slate-950 border-slate-300 shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                >
                  <option value="register" className="bg-slate-900 text-white py-1">➕ {t.navRegister}</option>
                  <option value="queue" className="bg-slate-900 text-white py-1">👥 {t.navQueue} ({toBengaliDigits(activeLiveQueueCount)})</option>
                  <option value="patientId" className="bg-slate-900 text-white py-1">🆔 {t.navPatientId} ({toBengaliDigits(allPatientIdRecords.length)})</option>
                  <option value="reports" className="bg-slate-900 text-white py-1">📊 {t.navReports}</option>
                  <option value="team" className="bg-slate-900 text-white py-1">☁️ {t.navTeam}</option>
                  <option value="settings" className="bg-slate-900 text-white py-1">⚙️ {t.navSettings}</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-80 text-slate-800" />
              </div>
            </div>

            <span className="text-[10px] text-emerald-200/90 font-bold hidden sm:inline">
              নিচের ফিক্সড বার দিয়েও পরিবর্তন করতে পারেন ↓
            </span>
          </div>
        </div>
      </header>

      {}
      <main className="max-w-7xl mx-auto px-4 py-5 w-full flex-1">
        {/* Registration Panel */}
        {activeTab === 'register' && (
          <div className={`max-w-xl mx-auto ${themeStyles.card} p-5 sm:p-6 space-y-4`}>
            <div className="border-b border-slate-200 pb-2.5 flex items-center justify-between">
              <div>
                <h2 className="text-base font-black text-slate-900">{t.navRegister}</h2>
                <p className="text-[11px] opacity-75">
                  বয়স ৪ বছরের কম হলে জোড় সংখ্যা (#২, #৪...), ৪ বা তদূর্ধ্ব হলে বিজোড় সংখ্যা (#১, #৩...) বরাদ্দ হবে
                </p>
              </div>
            </div>

            <form onSubmit={handleRegisterPatient} className="space-y-3.5">
              <div className="grid grid-cols-12 gap-2 sm:gap-3 items-end">
                <div className="col-span-12 sm:col-span-6">
                  <label className="block text-xs font-bold mb-1 truncate">{t.patientName}</label>
                  <input
                    type="text"
                    required
                    lang="bn"
                    placeholder={t.namePlaceholder}
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    className={`w-full px-3 py-2.5 text-sm font-semibold focus:outline-none ${themeStyles.input}`}
                  />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <label className="block text-xs font-bold mb-1 truncate">{t.ageYears}</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    placeholder="২৫"
                    value={ageYears}
                    onChange={(e) => {
                      const val = e.target.value.replace(/[^0-9০-৯]/g, '');
                      setAgeYears(val);
                    }}
                    className={`w-full px-2 py-2.5 text-sm font-bold text-center focus:outline-none ${themeStyles.input}`}
                  />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <label className="block text-xs font-bold mb-1 truncate">{t.ageMonths}</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="০"
                    value={ageMonths}
                    onChange={(e) => {
                      const val = e.target.value.replace(/[^0-9০-৯]/g, '');
                      setAgeMonths(val);
                    }}
                    className={`w-full px-2 py-2.5 text-sm font-bold text-center focus:outline-none ${themeStyles.input}`}
                  />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <label className="block text-xs font-bold mb-1 truncate">{t.ageDays}</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="০"
                    value={ageDays}
                    onChange={(e) => {
                      const val = e.target.value.replace(/[^0-9০-৯]/g, '');
                      setAgeDays(val);
                    }}
                    className={`w-full px-2 py-2.5 text-sm font-bold text-center focus:outline-none ${themeStyles.input}`}
                  />
                </div>
              </div>

              {/* Age presets + Fast Add button */}
              <div className="flex items-stretch gap-2 pt-1">
                <div className={`flex-1 ${themeStyles.subCard} p-3 rounded-2xl transition flex flex-col justify-between`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <Clock className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{t.quickPresets}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpenAgePanel(!openAgePanel)}
                      className="p-1.5 rounded-lg hover:bg-slate-200 opacity-75 hover:opacity-100 transition cursor-pointer"
                    >
                      {openAgePanel ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>

                  {openAgePanel && (
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      {AGE_PRESETS.map((p) => {
                        const isSelected = parseBengaliDigits(ageYears) === String(p.years) && parseBengaliDigits(ageMonths) === String(p.months);
                        return (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => {
                              setAgeYears(toBengaliDigits(p.years));
                              setAgeMonths(toBengaliDigits(p.months));
                            }}
                            className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition cursor-pointer ${
                              isSelected ? 'bg-emerald-700 text-white border-emerald-800 shadow-sm' : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || !patientName.trim()}
                  className="w-12 sm:w-14 self-stretch rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 disabled:opacity-40 disabled:hover:bg-emerald-600 text-white flex items-center justify-center transition shadow-md shadow-emerald-700/30 border border-emerald-400 shrink-0 cursor-pointer"
                  title="সিরিয়াল নিশ্চিত করুন"
                >
                  <UserPlus className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                </button>
              </div>

              <div className="space-y-2.5 pt-1">
                <div className={`${themeStyles.subCard} p-3 rounded-2xl transition`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                      <span>তারিখ</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpenDatePanel(!openDatePanel)}
                      className="p-1.5 rounded-lg hover:bg-slate-200 opacity-75 hover:opacity-100 transition cursor-pointer"
                    >
                      {openDatePanel ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>

                  {openDatePanel && (
                    <div className="pt-2">
                      <div className="grid grid-cols-7 gap-1 w-full">
                        {upcomingSevenDays.map((d) => {
                          const isSelected = appointmentDate === d.isoDate;
                          return (
                            <button
                              key={d.isoDate}
                              type="button"
                              onClick={() => setAppointmentDate(d.isoDate)}
                              className={`py-1.5 px-0.5 text-center rounded-xl text-xs font-bold border transition cursor-pointer flex flex-col items-center justify-center ${
                                isSelected ? 'bg-emerald-700 text-white border-emerald-800 shadow-sm ring-1 ring-emerald-500' : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                              }`}
                            >
                              <span className="leading-tight text-[11px] whitespace-nowrap">{d.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className={`${themeStyles.subCard} p-3 rounded-2xl transition`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <Phone className="w-3.5 h-3.5 text-emerald-600" />
                      <span>মোবাইল নম্বর</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpenPhonePanel(!openPhonePanel)}
                      className="p-1.5 rounded-lg hover:bg-slate-200 opacity-75 hover:opacity-100 transition cursor-pointer"
                    >
                      {openPhonePanel ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>

                  {openPhonePanel && (
                    <div className="pt-2 space-y-1">
                      <input
                        type="tel"
                        placeholder="যেমন: 01712345678"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        className={`w-full px-3 py-2 text-sm font-semibold focus:outline-none ${themeStyles.input}`}
                      />
                    </div>
                  )}
                </div>

                <div className={`${themeStyles.subCard} p-3 rounded-2xl transition`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <Activity className="w-3.5 h-3.5 text-emerald-600" />
                      <span>প্রধান লক্ষণ / উপসর্গ</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpenSymptomsPanel(!openSymptomsPanel)}
                      className="p-1.5 rounded-lg hover:bg-slate-200 opacity-75 hover:opacity-100 transition cursor-pointer"
                    >
                      {openSymptomsPanel ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>

                  {openSymptomsPanel && (
                    <div className="pt-2 space-y-2">
                      <input
                        type="text"
                        placeholder="যেমন: ৩ দিন ধরে জ্বর, সর্দি ও তীব্র কাশি"
                        value={symptoms}
                        onChange={(e) => setSymptoms(e.target.value)}
                        className={`w-full px-3 py-2 text-sm font-semibold focus:outline-none ${themeStyles.input}`}
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {['জ্বর ও ঠান্ডা', 'কাশি ও শ্বাসকষ্ট', 'পেটব্যথা', 'বমি ভাব', 'দুর্বলতা'].map((sym) => (
                          <button
                            key={sym}
                            type="button"
                            onClick={() => setSymptoms(prev => (prev ? `${prev}, ${sym}` : sym))}
                            className="text-[10px] sm:text-[11px] px-2.5 py-1 rounded-lg border font-bold cursor-pointer transition shadow-2xs bg-emerald-50 hover:bg-emerald-100 text-emerald-950 border-emerald-300"
                          >
                            +{sym}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </form>
          </div>
        )}

        {/* Live Queue Panel */}
        {activeTab === 'queue' && (
          <div className="space-y-2.5">
            {/* তারিখ ও ফিল্টার কন্ট্রোল প্যানেল */}
            <div className={`${themeStyles.card} px-3 py-1.5 sm:px-3 sm:py-1.5 rounded-2xl shadow-md border border-slate-200`}>
              <div className="flex sm:hidden items-center justify-between pb-1 border-b border-slate-200 mb-1">
                <span className="text-[11px] font-bold text-slate-800">তারিখ ও ফিল্টার কন্ট্রোল</span>
                <button
                  onClick={() => setMobileFilterOpen(!mobileFilterOpen)}
                  className="p-0.5 rounded-md hover:bg-slate-100 text-emerald-700 transition cursor-pointer flex items-center justify-center"
                >
                  {mobileFilterOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>

              <div className={`${mobileFilterOpen ? 'block' : 'hidden sm:block'}`}>
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-1.5">
                  {/* Panel 1: তারিখ নির্বাচন */}
                  <div className={`${themeStyles.subCard} px-2 py-1 rounded-xl border border-slate-200 flex items-center gap-1.5 overflow-x-auto shrink-0 shadow-xs w-full lg:w-auto`}>
                    <div className="flex items-center text-emerald-700 shrink-0" title="তারিখ নির্বাচন">
                      <Calendar className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {upcomingSevenDays.map((d) => {
                        const isSelected = queueSelectedDate === d.isoDate;
                        const countForDay = (patientsByDate[d.isoDate] || []).length;
                        return (
                          <button
                            key={d.isoDate}
                            onClick={() => setQueueSelectedDate(d.isoDate)}
                            className={`py-0.5 px-2 text-center rounded-lg text-xs font-bold border transition cursor-pointer shrink-0 ${
                              isSelected
                                ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs ring-1 ring-emerald-500'
                                : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                            }`}
                          >
                            <span className="leading-tight text-[11px] whitespace-nowrap">
                              {d.label} {countForDay > 0 ? `(${toBengaliDigits(countForDay)})` : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Panel 2: ফিল্টার স্ট্যাটাস কন্ট্রোল */}
                  <div className={`${themeStyles.subCard} px-2 py-1 rounded-xl border border-slate-200 flex items-center justify-center gap-1 overflow-x-auto text-xs shadow-xs w-full lg:w-auto`}>
                    <button
                      onClick={() => setFilterStatus('ALL')}
                      className={`px-2 py-0.5 rounded-lg text-xs font-bold border transition cursor-pointer shrink-0 ${
                        filterStatus === 'ALL' ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs' : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                      }`}
                    >
                      সকল ({toBengaliDigits(activeQueuePatients.length)})
                    </button>
                    <button
                      onClick={() => setFilterStatus('WAITING')}
                      className={`px-2 py-0.5 rounded-lg text-xs font-bold border transition cursor-pointer shrink-0 ${
                        filterStatus === 'WAITING' ? 'bg-amber-600 text-white border-amber-700 shadow-xs' : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                      }`}
                    >
                      অপেক্ষমান
                    </button>
                    <button
                      onClick={() => setFilterStatus('CHILD')}
                      className={`px-2 py-0.5 rounded-lg text-xs font-bold border transition cursor-pointer shrink-0 ${
                        filterStatus === 'CHILD' ? 'bg-blue-600 text-white border-blue-700 shadow-xs' : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                      }`}
                    >
                      শিশু
                    </button>
                    <button
                      onClick={() => setFilterStatus('GENERAL')}
                      className={`px-2 py-0.5 rounded-lg text-xs font-bold border transition cursor-pointer shrink-0 ${
                        filterStatus === 'GENERAL' ? 'bg-teal-700 text-white border-teal-800 shadow-xs' : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                      }`}
                    >
                      সাধারণ
                    </button>
                  </div>

                  {/* Panel 3: অ্যাকশন কন্ট্রোল */}
                  <div className={`${themeStyles.subCard} px-2 py-1 rounded-xl border border-slate-200 flex items-center gap-1.5 w-full lg:w-auto shrink-0 shadow-xs justify-between sm:justify-start`}>
                    <button
                      onClick={handleCallNextPatient}
                      disabled={selectedDateWaitingCount === 0}
                      className="py-1 px-2.5 flex-1 sm:flex-initial bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-slate-950 font-black text-xs rounded-lg shadow-xs transition flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                      title="অপেক্ষমান রোগীকে ডাকুন"
                    >
                      <PhoneCall className="w-3.5 h-3.5 text-slate-950 shrink-0" />
                      <span className="truncate">রোগী ডাকুন</span>
                      {selectedDateWaitingCount > 0 && (
                        <span className="bg-slate-950 text-amber-300 font-mono px-1.5 py-0.2 rounded text-[10px] font-bold shrink-0">
                          {toBengaliDigits(selectedDateWaitingCount)}
                        </span>
                      )}
                    </button>

                    <button
                      onClick={handleCompleteAndCallNext}
                      disabled={selectedDateWaitingCount === 0 && selectedDateCalledCount === 0}
                      className="p-1 sm:py-1 sm:px-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-black text-xs rounded-lg shadow-xs transition flex items-center justify-center cursor-pointer shrink-0"
                      title="বর্তমান রোগীর সেবা সম্পন্ন করে পরবর্তী রোগী ডাকুন"
                    >
                      <CheckCircle className="w-3.5 h-3.5 text-white" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* স্বতন্ত্র সার্চ বার */}
            <div className={`${themeStyles.card} p-2 sm:p-2.5 rounded-2xl shadow-sm border border-slate-200`}>
              <div className="relative w-full">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-60 text-emerald-700" />
                <input
                  type="text"
                  placeholder="নাম বা সিরিয়াল দিয়ে খুঁজুন..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={`w-full pl-9 pr-9 py-2 text-xs sm:text-sm font-semibold focus:outline-none rounded-xl ${themeStyles.input}`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs cursor-pointer p-1"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* রোগীর তালিকা কার্ডসমূহ */}
            <div className="space-y-2.5">
              {activeQueuePatients.length === 0 ? (
                <div className={`${themeStyles.card} p-10 text-center space-y-2`}>
                  <Users className="w-10 h-10 opacity-30 mx-auto" />
                  <p className="text-sm font-bold opacity-70">এই তারিখে কোনো রোগী তালিকাভুক্ত নেই</p>
                </div>
              ) : (
                activeQueuePatients.map((patient) => {
                  const isChild = patient.isChildUnder4;

                  const getStatusCardClasses = () => {
                    switch (patient.status) {
                      case 'COMPLETED':
                        return 'bg-emerald-50 border border-emerald-300 border-l-emerald-600 text-emerald-950 shadow-sm';
                      case 'CALLED':
                        return 'bg-blue-50 border border-blue-300 border-l-blue-600 text-blue-950 ring-2 ring-blue-400 shadow-md';
                      case 'ABSENT':
                        return 'bg-purple-50 border border-purple-300 border-l-purple-600 text-purple-950 shadow-sm';
                      case 'CANCELLED':
                        return 'bg-rose-50 border border-rose-300 border-l-rose-600 text-rose-950 opacity-90 shadow-sm';
                      case 'WAITING':
                      default:
                        return `${themeStyles.card} ${isChild ? 'border-l-blue-500' : 'border-l-emerald-600'}`;
                    }
                  };

                  return (
                    <div
                      key={patient.id}
                      className={`p-3 sm:p-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all duration-300 hover:shadow-lg border-l-4 ${getStatusCardClasses()}`}
                    >
                      <div className="flex items-start sm:items-center gap-3">
                        <div
                          className={`w-11 h-11 rounded-2xl flex flex-col items-center justify-center font-black shrink-0 shadow-sm ${
                            isChild ? themeStyles.badgeChild : themeStyles.badgeGen
                          }`}
                        >
                          <span className="text-[9px] uppercase leading-none opacity-80">টোকেন</span>
                          <span className="text-base sm:text-lg leading-none mt-0.5">#{toBengaliDigits(patient.serialNumber)}</span>
                        </div>

                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3 className="text-sm sm:text-base font-black text-slate-900">{patient.name}</h3>
                            {patient.status === 'COMPLETED' && (
                              <span className="text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded-md flex items-center gap-1">
                                <CheckCircle className="w-3 h-3 text-emerald-600" />
                                <span>সেবা সম্পন্ন</span>
                              </span>
                            )}
                            {patient.status === 'CALLED' && (
                              <span className="text-[10px] font-black bg-blue-100 text-blue-800 border border-blue-300 px-2 py-0.5 rounded-md flex items-center gap-1 animate-pulse">
                                <PhoneForwarded className="w-3 h-3 text-blue-600" />
                                <span>বর্তমানে ডাকা হচ্ছে</span>
                              </span>
                            )}
                            {patient.status === 'ABSENT' && (
                              <span className="text-[10px] font-black bg-purple-100 text-purple-800 border border-purple-300 px-2 py-0.5 rounded-md flex items-center gap-1">
                                <UserX className="w-3 h-3 text-purple-600" />
                                <span>অনুপস্থিত</span>
                              </span>
                            )}
                            {patient.status === 'CANCELLED' && (
                              <span className="text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300 px-2 py-0.5 rounded-md flex items-center gap-1">
                                <XCircle className="w-3 h-3 text-rose-600" />
                                <span>স্থগিত / বাতিল</span>
                              </span>
                            )}
                            {patient.patientCode && (
                              <span className="text-[10px] font-mono font-black bg-emerald-100 text-emerald-900 border border-emerald-300 px-2 py-0.5 rounded-md">
                                ID: {patient.patientCode}
                              </span>
                            )}
                            <span className="text-[11px] font-semibold opacity-75 bg-slate-100 px-1.5 py-0.5 rounded-md text-slate-700">
                              {toBengaliDigits(patient.ageYears)}y {toBengaliDigits(patient.ageMonths)}m {toBengaliDigits(patient.ageDays || 0)}d
                            </span>
                            {patient.phoneNumber && (
                              <button
                                onClick={() => handleSendWhatsApp(patient, activeQueuePatients)}
                                className="text-[10px] bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded-lg flex items-center gap-1 cursor-pointer transition font-bold"
                              >
                                <MessageCircle className="w-3 h-3 text-emerald-700" />
                                <span>WhatsApp ({patient.phoneNumber})</span>
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-2 text-[11px] opacity-75 font-medium mt-0.5 text-slate-600">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3 opacity-60" />
                              <span>{patient.registeredAt}</span>
                            </span>
                            {patient.symptoms && (
                              <>
                                <span>•</span>
                                <span className="font-semibold text-slate-700">{patient.symptoms}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-xs font-bold p-1 sm:p-0 rounded-xl">
                        <span className="flex items-center gap-1 text-emerald-800">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>{getProjectedCallTime(patient, activeQueuePatients)}</span>
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 self-end sm:self-center flex-wrap justify-end">
                        <button
                          onClick={() => handleUpdateStatus(patient.id, 'COMPLETED')}
                          className="p-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-xl transition cursor-pointer border border-emerald-300"
                          title="সেবা সম্পন্ন"
                        >
                          <CheckCircle className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleUpdateStatus(patient.id, 'CALLED')}
                          className="p-1.5 bg-amber-100 hover:bg-amber-200 text-amber-800 rounded-xl transition cursor-pointer border border-amber-300"
                          title="Recall (পুনরায় ডাকুন)"
                        >
                          <PhoneForwarded className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleUpdateStatus(patient.id, 'ABSENT')}
                          className="p-1.5 bg-purple-100 hover:bg-purple-200 text-purple-800 rounded-xl transition cursor-pointer border border-purple-300"
                          title="অনুপস্থিত"
                        >
                          <UserX className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleUpdateStatus(patient.id, 'CANCELLED')}
                          className="p-1.5 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded-xl transition cursor-pointer border border-rose-300"
                          title="বাতিল"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleUpdateStatus(patient.id, 'WAITING')}
                          className="p-1.5 bg-cyan-100 hover:bg-cyan-200 text-cyan-800 rounded-xl transition cursor-pointer border border-cyan-300"
                          title="পুনরায় অপেক্ষমান তালিকায় ফিরিয়ে আনা"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Patient ID Panel */}
        {activeTab === 'patientId' && (
          <div className="max-w-6xl mx-auto space-y-4">
            <input
              type="file"
              ref={patientIdFileInputRef}
              onChange={handleProcessImportedFile}
              accept=".csv,.json,text/csv,application/json"
              className="hidden"
            />

            {patientIdImportToast && (
              <div className="bg-emerald-700 text-white px-4 py-2.5 rounded-2xl text-xs font-black flex items-center justify-between shadow-lg animate-fadeIn">
                <div className="flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 shrink-0 text-emerald-300" />
                  <span>{patientIdImportToast}</span>
                </div>
              </div>
            )}

            {quickSerialToast && (
              <div className="bg-emerald-600 text-white px-4 py-2.5 rounded-2xl text-xs font-black flex items-center justify-between shadow-lg">
                <div className="flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 shrink-0" />
                  <span>{quickSerialToast}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('queue')}
                  className="px-2.5 py-1 bg-white text-emerald-900 rounded-lg text-[11px] font-black cursor-pointer"
                >
                  সিরিয়াল দেখুন →
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className={`lg:col-span-5 ${themeStyles.card} p-5 space-y-4`}>
                <div className="border-b border-slate-200 pb-2.5 flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-black">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm sm:text-base font-black text-slate-900">Patient ID তৈরি ও নিবন্ধন</h2>
                      <p className="text-[11px] opacity-75">রোগীর স্থায়ী আইডি কার্ড ও দ্রুত সিরিয়াল ব্যবস্থাপনা</p>
                    </div>
                  </div>
                </div>

                <form onSubmit={handleCreatePatientIdRecord} className="space-y-3">
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-4">
                      <label className="block text-[11px] font-bold mb-1">ID প্রিফিক্স</label>
                      <input
                        type="text"
                        value={patientIdPrefix}
                        onChange={(e) => setPatientIdPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                        placeholder="AMH"
                        className={`w-full px-2.5 py-2 text-xs font-mono font-black uppercase text-center focus:outline-none ${themeStyles.input}`}
                      />
                    </div>
                    <div className="col-span-8">
                      <label className="block text-[11px] font-bold mb-1">কাস্টম Patient ID (ঐচ্ছিক)</label>
                      <input
                        type="text"
                        value={customPatientIdInput}
                        onChange={(e) => setCustomPatientIdInput(e.target.value)}
                        placeholder={`ফাঁকা রাখলে অটো: ${patientIdPrefix || 'AMH'}-${String(allPatientIdRecords.length + 1).padStart(5, '0')}`}
                        className={`w-full px-3 py-2 text-xs font-mono font-bold focus:outline-none ${themeStyles.input}`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1">রোগীর নাম *</label>
                    <input
                      type="text"
                      required
                      placeholder="যেমন: মোঃ আব্দুল করিম"
                      value={idFormName}
                      onChange={(e) => setIdFormName(e.target.value)}
                      className={`w-full px-3 py-2 text-xs font-semibold focus:outline-none ${themeStyles.input}`}
                    />
                  </div>

                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-4">
                      <label className="block text-[11px] font-bold mb-1">বয়স (বছর)</label>
                      <input
                        type="text"
                        value={idFormAgeYears}
                        onChange={(e) => setIdFormAgeYears(e.target.value.replace(/[^0-9০-৯]/g, ''))}
                        placeholder="২৫"
                        className={`w-full px-2 py-2 text-xs font-bold text-center focus:outline-none ${themeStyles.input}`}
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="block text-[11px] font-bold mb-1">বয়স (মাস)</label>
                      <input
                        type="text"
                        value={idFormAgeMonths}
                        onChange={(e) => setIdFormAgeMonths(e.target.value.replace(/[^0-9০-৯]/g, ''))}
                        placeholder="০"
                        className={`w-full px-2 py-2 text-xs font-bold text-center focus:outline-none ${themeStyles.input}`}
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="block text-[11px] font-bold mb-1">বয়স (দিন)</label>
                      <input
                        type="text"
                        value={idFormAgeDays}
                        onChange={(e) => setIdFormAgeDays(e.target.value.replace(/[^0-9০-৯]/g, ''))}
                        placeholder="০"
                        className={`w-full px-2 py-2 text-xs font-bold text-center focus:outline-none ${themeStyles.input}`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1">মোবাইল নম্বর *</label>
                    <input
                      type="tel"
                      required
                      placeholder="যেমন: 01712345678"
                      value={idFormPhone}
                      onChange={(e) => setIdFormPhone(e.target.value)}
                      className={`w-full px-3 py-2 text-xs font-semibold focus:outline-none ${themeStyles.input}`}
                    />
                  </div>

                  <div className={`${themeStyles.subCard} p-3 rounded-2xl space-y-2 border border-slate-200`}>
                    <div className="flex items-center justify-between flex-wrap gap-1">
                      <label className="block text-xs font-bold flex items-center gap-1.5 text-emerald-800">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>তারিখ অথবা জন্ম তারিখ নির্বাচন</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="block text-[11px] font-bold mb-1 opacity-80 text-slate-700">
                          জন্ম তারিখ (ঐচ্ছিক):
                        </label>
                        <input
                          type="date"
                          value={idFormDob}
                          onChange={handleDobChange}
                          className={`w-full px-2.5 py-1.5 text-xs font-bold focus:outline-none ${themeStyles.input}`}
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold mb-1 opacity-80 text-slate-700">
                          নিবন্ধন তারিখ:
                        </label>
                        <input
                          type="date"
                          value={idFormRegDate}
                          onChange={(e) => setIdFormRegDate(e.target.value)}
                          className={`w-full px-2.5 py-1.5 text-xs font-bold focus:outline-none ${themeStyles.input}`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className={`${themeStyles.subCard} p-3 rounded-2xl border border-slate-200`}>
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-bold text-slate-800">রক্তের গ্রুপ</label>
                      <select
                        value={idFormBloodGroup}
                        onChange={(e) => setIdFormBloodGroup(e.target.value)}
                        className={`w-40 px-2.5 py-1.5 text-xs font-bold focus:outline-none ${themeStyles.input}`}
                      >
                        <option value="">নির্বাচন (ঐচ্ছিক)</option>
                        {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map(bg => (
                          <option key={bg} value={bg}>{bg}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1">রোগীর সংক্ষিপ্ত নোট / ঠিকানা</label>
                    <input
                      type="text"
                      placeholder="যেমন: ডায়াবেটিস / ময়মনসিংহ"
                      value={idFormNotes}
                      onChange={(e) => setIdFormNotes(e.target.value)}
                      className={`w-full px-3 py-2 text-xs font-semibold focus:outline-none ${themeStyles.input}`}
                    />
                  </div>

                  <button
                    type="submit"
                    className={`w-full py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${themeStyles.buttonPrimary}`}
                  >
                    <Plus className="w-4 h-4" />
                    <span>নতুন Patient ID কার্ড তৈরি করুন</span>
                  </button>
                </form>
              </div>

              <div className={`lg:col-span-7 ${themeStyles.card} p-5 space-y-4`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-200 pb-3">
                  <h3 className="text-sm sm:text-base font-black flex items-center gap-1.5 sm:gap-2 whitespace-nowrap text-slate-900">
                    <span>নিবন্ধিত রোগীর তালিকা</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold whitespace-nowrap">
                      {toBengaliDigits(allPatientIdRecords.length)} জন
                    </span>
                  </h3>

                  <div className="flex items-center gap-1.5 w-full sm:w-auto justify-between sm:justify-end">
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleTriggerPatientIdImport}
                        className="p-2 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-300 transition flex items-center justify-center cursor-pointer shadow-xs shrink-0"
                        title="ইমপোর্ট"
                      >
                        <Upload className="w-3.5 h-3.5 text-emerald-700" />
                      </button>

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setExportMenuOpen(prev => !prev)}
                          className="p-2 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-300 transition flex items-center justify-center gap-0.5 cursor-pointer shadow-xs shrink-0"
                          title="এক্সপোর্ট"
                        >
                          <Download className="w-3.5 h-3.5 text-emerald-700" />
                          <ChevronDown className="w-2.5 h-2.5 opacity-70" />
                        </button>

                        {exportMenuOpen && (
                          <div className="absolute right-0 top-full mt-1.5 w-52 bg-white border border-slate-200 rounded-xl shadow-2xl p-1.5 z-40 space-y-1 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                handleExportPatientIdsCsv();
                                setExportMenuOpen(false);
                              }}
                              className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-100 flex items-center gap-2 font-semibold text-slate-700 transition cursor-pointer"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>CSV ফাইল (.csv)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                handleExportPatientIdsJson();
                                setExportMenuOpen(false);
                              }}
                              className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-100 flex items-center gap-2 font-semibold text-slate-700 transition cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                              <span>JSON ব্যাকআপ (.json)</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="relative flex-1 sm:min-w-[170px]">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
                      <input
                        type="text"
                        value={patientIdSearch}
                        onChange={(e) => setPatientIdSearch(e.target.value)}
                        placeholder="খুঁজুন..."
                        className={`w-full pl-8 pr-3 py-1.5 text-xs font-semibold focus:outline-none ${themeStyles.input}`}
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                  {allPatientIdRecords.map((rec) => (
                    <div
                      key={rec.patientCode + '-' + (rec.id || '')}
                      className={`${themeStyles.subCard} p-3 sm:p-3.5 rounded-2xl border border-slate-200 space-y-2.5 hover:shadow-md transition`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="px-2.5 py-1 rounded-xl bg-emerald-700 text-white font-mono font-black text-xs text-center shrink-0 shadow-xs flex items-center gap-1.5">
                            <span className="text-[9px] uppercase opacity-75 font-sans">ID</span>
                            <span>{rec.patientCode}</span>
                          </div>

                          <h4 className="text-sm font-black text-slate-900">{rec.name}</h4>

                          <span className="text-[11px] font-bold opacity-75 bg-slate-200 px-1.5 py-0.5 rounded-md text-slate-700">
                            {toBengaliDigits(rec.ageYears || 0)}y {toBengaliDigits(rec.ageMonths || 0)}m
                          </span>

                          {rec.bloodGroup && (
                            <span className="text-[10px] font-black bg-rose-100 text-rose-700 border border-rose-300 px-1.5 py-0.5 rounded-md">
                              {rec.bloodGroup}
                            </span>
                          )}

                          {rec.phoneNumber && (
                            <span className="flex items-center gap-1 text-[11px] font-semibold opacity-85 bg-slate-100 px-2 py-0.5 rounded-md text-slate-700">
                              <Phone className="w-3 h-3 opacity-70" />
                              <span>{rec.phoneNumber}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
                        <div className="text-xs opacity-75 truncate text-slate-600">
                          {rec.symptoms ? (
                            <span className="font-medium bg-slate-100 px-2 py-1 rounded-lg inline-block truncate max-w-md">
                              📝 {rec.symptoms}
                            </span>
                          ) : (
                            <span className="text-[11px] opacity-50 italic">কোনো অতিরিক্ত নোট নেই</span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                          <button
                            type="button"
                            onClick={async () => {
                              await safeCopyToClipboard(rec.patientCode);
                              setCopiedPatientId(rec.patientCode);
                              setTimeout(() => setCopiedPatientId(''), 2000);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                          >
                            {copiedPatientId === rec.patientCode ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedPatientId === rec.patientCode ? 'কপি হয়েছে' : 'ID কপি'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenEditPatientId(rec)}
                            className="px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 border border-amber-300 text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>এডিট</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setSelectedIdCardPatient(rec)}
                            className="px-2.5 py-1.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-300 text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>ID কার্ড</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleQuickAddSerialFromId(rec)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shadow-xs transition"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>সিরিয়াল দিন</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Reports Panel */}
        {activeTab === 'reports' && (
          <div className={`max-w-4xl mx-auto ${themeStyles.card} p-5 sm:p-6 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-black text-slate-900">{t.navReports}</h2>
                <p className="text-xs opacity-70">তারিখ নির্বাচন করে পূর্ববর্তী ও পরবর্তী দিনের রিপোর্ট দেখুন</p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={reportSelectedDate}
                  onChange={(e) => setReportSelectedDate(e.target.value)}
                  className={`px-3 py-1.5 text-xs font-bold focus:outline-none ${themeStyles.input}`}
                />
                <button
                  onClick={() => setReportSelectedDate(TODAY_KEY)}
                  className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 rounded-xl text-xs font-bold border border-slate-300 transition cursor-pointer text-slate-800"
                >
                  আজ
                </button>

                {currentUser?.isAdmin && (
                  <button
                    onClick={() =>
                      triggerAdminAction(
                        'DELETE_DATE_HISTORY',
                        reportSelectedDate,
                        'তারিখের রেকর্ড মুছুন',
                        `${reportSelectedDate} তারিখের সকল রোগীর তালিকা মুছে ফেলতে অ্যাডমিন পাসওয়ার্ড দিন`
                      )
                    }
                    className="p-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-700 border border-rose-300 transition cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}

                {currentUser?.isAdmin && lastDeletedDateBackup && (
                  <button
                    onClick={handleRestoreDeletedData}
                    className="p-2 rounded-xl bg-teal-100 hover:bg-teal-200 text-teal-800 border border-teal-300 transition cursor-pointer animate-pulse"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className={`p-3 rounded-xl border border-slate-200 ${themeStyles.subCard}`}>
                <span className="text-[11px] font-bold opacity-70 block text-slate-700">মোট রোগী</span>
                <span className="text-xl font-black text-slate-900">{toBengaliDigits(reportDatePatients.length)}</span>
              </div>
              <div className="p-3 bg-blue-100 rounded-xl border border-blue-200">
                <span className="text-[11px] font-bold text-blue-800 block">শিশু (&lt; ৪ বছর)</span>
                <span className="text-xl font-black text-blue-900">{toBengaliDigits(reportDatePatients.filter(p => p.isChildUnder4).length)}</span>
              </div>
              <div className="p-3 bg-emerald-100 rounded-xl border border-emerald-200">
                <span className="text-[11px] font-bold text-emerald-800 block">সাধারণ (≥ ৪ বছর)</span>
                <span className="text-xl font-black text-emerald-900">{toBengaliDigits(reportDatePatients.filter(p => !p.isChildUnder4).length)}</span>
              </div>
              <div className="p-3 bg-amber-100 rounded-xl border border-amber-200">
                <span className="text-[11px] font-bold text-amber-800 block">সেবা সম্পন্ন</span>
                <span className="text-xl font-black text-amber-900">{toBengaliDigits(reportDatePatients.filter(p => p.status === 'COMPLETED').length)}</span>
              </div>
            </div>
          </div>
        )}

        {/* Team and Cloud Sync Panel */}
        {activeTab === 'team' && (
          <div className="max-w-4xl mx-auto space-y-4">
            <div className={`${themeStyles.card} p-5 space-y-3`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black flex items-center gap-1.5 text-slate-900">
                    <Wifi className="w-4 h-4 text-emerald-700" />
                    <span>মাল্টি-মোবাইল ক্লাউড সিঙ্ক চ্যানেল</span>
                  </h3>
                  <p className="text-xs opacity-70">যেকোনো ডিভাইস থেকে একই রুম কোড দিলে স্বয়ংক্রিয়ভাবে সিঙ্ক হবে</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopyShareLink}
                    className="px-3 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-300 text-xs font-bold rounded-xl flex items-center gap-1 transition cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? 'লিংক কপি হয়েছে!' : 'লিংক কপি'}</span>
                  </button>
                  <button
                    onClick={() => setShowQrModal(true)}
                    className="p-1.5 bg-slate-200 hover:bg-slate-300 border border-slate-300 rounded-xl transition cursor-pointer text-slate-800"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl text-emerald-900">
                <span className={`w-2.5 h-2.5 rounded-full ${connectedBrokersCount > 0 ? 'bg-emerald-600 animate-pulse' : 'bg-amber-500 animate-ping'}`}></span>
                <span>রুম কোড: <strong className="font-mono text-emerald-800">{normalizeRoomKey(syncChannelId)}</strong></span>
                {lastSyncedAtText && (
                  <>
                    <span>•</span>
                    <span>সর্বশেষ সিঙ্ক: {lastSyncedAtText}</span>
                  </>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                <input
                  type="text"
                  value={roomInputDraft}
                  onChange={(e) => setRoomInputDraft(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                  className={`flex-1 px-3 py-2 text-xs font-mono font-bold focus:outline-none ${themeStyles.input}`}
                  placeholder="রুম কোড লিখুন"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = normalizeRoomKey(roomInputDraft);
                    setSyncChannelId(clean);
                    setRoomInputDraft(clean);
                    setSyncToast(`✓ সিঙ্ক রুম "${clean}"-এ সংযুক্ত করা হয়েছে!`);
                    setTimeout(() => setSyncToast(''), 3000);
                  }}
                  className="px-3 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>রুম সেট করুন</span>
                </button>
                <button
                  type="button"
                  onClick={handleManualSyncRefresh}
                  className="px-3 py-2 text-xs font-bold bg-slate-800 hover:bg-slate-900 text-white rounded-lg flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                >
                  <RefreshCw className={`w-3 h-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  <span>এখনই সিঙ্ক করুন</span>
                </button>
              </div>
            </div>

            <div className={`${themeStyles.card} p-5 space-y-4`}>
              <h3 className="text-sm font-bold flex items-center gap-1.5 border-b border-slate-200 pb-2 text-slate-900">
                <Users className="w-4 h-4 text-emerald-700" />
                <span>টিম প্যানেল ও সক্রিয় মেম্বার</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {teamMembers.map(member => {
                  const isActive = currentUser?.id === member.id;
                  return (
                    <div
                      key={member.id}
                      className={`p-3 rounded-xl border flex items-center justify-between transition ${
                        isActive ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500' : `${themeStyles.subCard} border-slate-200`
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className={`w-9 h-9 rounded-lg text-white font-black text-xs flex items-center justify-center shrink-0 ${member.color || 'bg-slate-600'}`}>
                          {member.name.charAt(0)}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-black text-slate-900">{member.name}</span>
                            {isActive && <span className="bg-emerald-700 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full">সক্রিয়</span>}
                            {member.isAdmin && <span className="bg-rose-100 text-rose-800 text-[9px] font-black px-1.5 py-0.5 rounded-full border border-rose-300">অ্যাডমিন</span>}
                          </div>
                          <span className="text-[11px] opacity-70 font-medium block text-slate-600">{member.role}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {currentUser?.isAdmin && (
                          <button
                            onClick={() => {
                              setEditingMember(member);
                              setEditName(member.name);
                              setEditRole(member.role);
                              setEditPin(member.pin);
                            }}
                            className="p-1.5 opacity-80 hover:opacity-100 hover:bg-slate-200 rounded-lg transition border border-slate-300 cursor-pointer text-slate-700"
                          >
                            <Settings className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!isActive && (
                          <button
                            onClick={() => setCurrentUser(member)}
                            className="px-2.5 py-1 text-xs font-bold bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg transition border border-slate-300 cursor-pointer"
                          >
                            সুইচ
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Settings Panel */}
        {activeTab === 'settings' && (
          <div className={`max-w-2xl mx-auto ${themeStyles.card} p-6 space-y-5`}>
            {/* Theme Picker */}
            <div className={`${themeStyles.subCard} p-5 space-y-4`}>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">থিম নির্বাচন করুন:</label>
              <div className="relative">
                <select
                  value={activeTheme}
                  onChange={(e) => {
                    const newTheme = e.target.value;
                    setActiveTheme(newTheme);
                    try {
                      localStorage.setItem('amh_active_theme', newTheme);
                    } catch {}
                  }}
                  className={`w-full px-4 py-3 text-sm font-bold appearance-none cursor-pointer ${themeStyles.input}`}
                >
                  {THEMES.map(th => (
                    <option key={th.id} value={th.id}>
                      {th.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none opacity-60" />
              </div>
            </div>

            {/* চেম্বার ও সময় সেটিংস কার্ড */}
            <div className={`${themeStyles.subCard} p-5 space-y-3 border border-emerald-300`}>
              <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                <div className="flex items-center gap-2 font-black text-xs text-emerald-800">
                  <Clock className="w-4 h-4" />
                  <span>চেম্বার ও সময় সেটিংস (লাইভ কিউ ক্যালকুলেশন)</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-bold mb-1 text-slate-700">চেম্বার শুরুর সময়:</label>
                  <input
                    type="time"
                    value={chamberStartTime}
                    onChange={(e) => {
                      const newTime = e.target.value;
                      setChamberStartTime(newTime);
                      broadcastFullState(patientsByDate, teamMembers, newTime, avgServiceMinutes, whatsappTemplate, patientIdDirectory, undefined, undefined, patientIdPrefix);
                    }}
                    className={`w-full px-3 py-2 text-xs font-bold focus:outline-none ${themeStyles.input}`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1 text-slate-700">রোগী প্রতি গড় সময়:</label>
                  <select
                    value={avgServiceMinutes}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setAvgServiceMinutes(val);
                      broadcastFullState(patientsByDate, teamMembers, chamberStartTime, val, whatsappTemplate, patientIdDirectory, undefined, undefined, patientIdPrefix);
                    }}
                    className={`w-full px-3 py-2 text-xs font-bold focus:outline-none ${themeStyles.input}`}
                  >
                    <option value="2">২ মিনিট</option>
                    <option value="3">৩ মিনিট (ডিফল্ট)</option>
                    <option value="5">৫ মিনিট</option>
                    <option value="7">৭ মিনিট</option>
                    <option value="10">১০ মিনিট</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Clinic Info Settings */}
            <div className={`${themeStyles.subCard} p-5 space-y-3 border border-slate-300`}>
              <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                <div className="flex items-center gap-2 font-black text-xs text-slate-900">
                  <Building2 className="w-4 h-4 text-emerald-700" />
                  <span>ক্লিনিক তথ্য</span>
                </div>
                {!currentUser?.isAdmin && (
                  <span className="text-[10px] bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full font-bold">ভিউ অনলি</span>
                )}
              </div>

              {currentUser?.isAdmin ? (
                <div className="space-y-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold mb-1 text-slate-700">ক্লিনিক বা প্রতিষ্ঠানের নাম:</label>
                    <input
                      type="text"
                      value={tempClinicName}
                      onChange={(e) => setTempClinicName(e.target.value)}
                      className={`w-full px-3 py-2 text-xs font-semibold focus:outline-none ${themeStyles.input}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1 text-slate-700">চিকিৎসকের নাম ও পদবি:</label>
                    <input
                      type="text"
                      value={tempDoctorTitle}
                      onChange={(e) => setTempDoctorTitle(e.target.value)}
                      className={`w-full px-3 py-2 text-xs font-semibold focus:outline-none ${themeStyles.input}`}
                    />
                  </div>
                  <div className="flex justify-end pt-1">
                    <button
                      onClick={() => {
                        setClinicNameState(tempClinicName);
                        setDoctorTitleState(tempDoctorTitle);
                        setClinicSaveSuccess(true);
                        setTimeout(() => setClinicSaveSuccess(false), 2500);
                      }}
                      className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shadow-sm transition"
                    >
                      {clinicSaveSuccess ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                      <span>{clinicSaveSuccess ? 'আপডেট হয়েছে!' : 'তথ্য সংরক্ষণ করুন'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 text-xs pt-1 opacity-90 font-medium text-slate-800">
                  <p><strong>প্রতিষ্ঠান:</strong> {clinicNameState}</p>
                  <p><strong>চিকিৎসক:</strong> {doctorTitleState}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {}
      {(selectedElementInfo || selectedElementsList.length > 0) && (
        <div
          data-select-ask-ignore="true"
          className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-2 sm:p-4 animate-fadeIn"
        >
          <div className="bg-slate-900 text-white w-[96vw] max-w-6xl xl:max-w-7xl h-[92vh] max-h-[94vh] p-4 sm:p-6 shadow-2xl flex flex-col border-2 border-amber-400 rounded-3xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-700 pb-3 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center border border-amber-400/40 shadow-inner">
                  <MousePointerClick className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black flex items-center gap-2">
                    {selectedElementsList.length > 1
                      ? `Select & Ask — বহু-উপাদান নির্দেশনা (${toBengaliDigits(selectedElementsList.length)}টি)`
                      : 'Select & Ask নিয়ন্ত্রণ ও প্রম্পট জেনারেটর'}
                    <span className="text-[10px] font-black bg-amber-400 text-slate-950 px-2 py-0.5 rounded-full uppercase tracking-wider">
                      সক্রিয়
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    {selectedElementsList.length > 1
                      ? 'নির্বাচিত উপাদানগুলোর জন্য সমন্বিত পরিবর্তনের নির্দেশ লিখুন বা ১০০টি প্রিসেট থেকে বেছে নিন'
                      : 'সহজে পড়তে ও দ্রুত সিলেক্ট করতে সর্বোচ্চ বড় আকারের প্যানেলে সাজানো প্রম্পট জেনারেটর'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedElementInfo(null);
                  setSelectedElementsList([]);
                }}
                className="w-9 h-9 rounded-2xl bg-white/10 hover:bg-rose-500/20 hover:text-rose-300 flex items-center justify-center text-sm font-bold opacity-80 hover:opacity-100 cursor-pointer transition border border-white/10"
                title="প্যানেল বন্ধ করুন"
              >
                ✕
              </button>
            </div>

            {/* Modal Body: Split view */}
            <div className="flex-1 overflow-y-auto lg:overflow-hidden pt-3 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 min-h-0">
              {/* বাম পাশ: ১০০টি প্রিসেট ব্রাউজার */}
              <div className="lg:col-span-7 flex flex-col space-y-2.5 h-full min-h-0">
                <div className="flex items-center justify-between gap-2 flex-wrap shrink-0">
                  <label className="block text-xs font-black text-slate-200 flex items-center gap-1.5">
                    <span className="text-amber-400">⚡</span>
                    <span>দ্রুত প্রিসেট নির্দেশ ব্রাউজার (এক ক্লিকে যোগ করুন):</span>
                  </label>
                  <span className="text-[10px] bg-amber-500/20 text-amber-300 font-extrabold px-2.5 py-0.5 rounded-full border border-amber-400/30 shadow-xs">
                    মোট ১০০টি প্রিসেট
                  </span>
                </div>

                {/* ড্রপডাউন সিলেক্টর */}
                <div className="relative shrink-0">
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      const found = SELECT_ASK_PRESETS.find(p => p.label === val);
                      if (found) {
                        setAskPromptInput(prev => prev ? `${prev}। ${found.prompt}` : found.prompt);
                      }
                      e.target.value = '';
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 text-slate-100 border border-slate-600 text-xs font-bold appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-400 shadow-sm"
                  >
                    <option value="" disabled>
                      -- ড্রপডাউন থেকে ১০০টি প্রিসেট নির্দেশ বেছে নিন (এক ক্লিকে যোগ) --
                    </option>
                    {PRESET_CATEGORIES.filter(c => c.id !== 'all').map(cat => (
                      <optgroup key={cat.id} label={cat.label} className="bg-slate-900 font-black text-amber-300">
                        {SELECT_ASK_PRESETS.filter(p => p.category === cat.id).map(p => (
                          <option key={p.id} value={p.label} className="bg-slate-800 text-white font-medium py-1">
                            #{toBengaliDigits(p.id)}. {p.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400" />
                </div>

                {/* ফিল্টার কন্ট্রোল ও সার্চ বার */}
                <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50 text-slate-300" />
                    <input
                      type="text"
                      value={presetSearchTerm}
                      onChange={(e) => setPresetSearchTerm(e.target.value)}
                      placeholder="🔍 প্রিসেট খুঁজুন (যেমন: মুছে, ফন্ট, সবুজ, মোবাইল, বাটন)..."
                      className="w-full pl-9 pr-8 py-2 text-xs bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                    {presetSearchTerm && (
                      <button
                        type="button"
                        onClick={() => setPresetSearchTerm('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1 overflow-x-auto pb-1 max-w-full shrink-0">
                    {PRESET_CATEGORIES.map(cat => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setPresetCategoryFilter(cat.id)}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition cursor-pointer border ${
                          presetCategoryFilter === cat.id
                            ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-sm font-black'
                            : 'bg-white/5 hover:bg-white/10 text-slate-300 border-white/10'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* স্ক্রোলেবল গ্রিড ব্রাউজার */}
                <div className="flex-1 overflow-y-auto pr-1 rounded-2xl border border-slate-800 p-2 bg-slate-950/60 space-y-1.5 min-h-[200px]">
                  {filteredPresetsList.length === 0 ? (
                    <div className="text-center py-10 text-xs text-slate-400 space-y-1">
                      <p>কোনো প্রিসেট পাওয়া যায়নি</p>
                      <button
                        type="button"
                        onClick={() => { setPresetSearchTerm(''); setPresetCategoryFilter('all'); }}
                        className="text-amber-400 font-bold underline cursor-pointer"
                      >
                        সবগুলো প্রিসেট দেখুন
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {filteredPresetsList.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setAskPromptInput(prev => prev ? `${prev}। ${p.prompt}` : p.prompt);
                          }}
                          className={`text-left p-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer flex flex-col justify-between gap-1 group shadow-xs ${
                            p.priority === 'urgent'
                              ? 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/30 text-rose-200'
                              : p.priority === 'high'
                              ? 'bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/30 text-amber-200'
                              : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold text-[11px] group-hover:text-amber-300 transition-colors flex items-center gap-1.5 truncate">
                              <span className="opacity-50 text-[10px] font-mono shrink-0">#{toBengaliDigits(p.id)}</span>
                              <span className="truncate">{p.label}</span>
                            </span>
                            <Plus className="w-3.5 h-3.5 text-amber-400 opacity-60 group-hover:opacity-100 shrink-0 transition" />
                          </div>
                          <p className="text-[10px] text-slate-400 line-clamp-2 leading-relaxed font-normal">
                            {p.prompt}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* ডান পাশ: নির্বাচিত উপাদান ও প্রম্পট কম্পোজার */}
              <div className="lg:col-span-5 flex flex-col space-y-3 h-full min-h-0 justify-between">
                <div className="space-y-3 flex-1 overflow-y-auto pr-1">
                  {/* নির্বাচিত উপাদান তথ্য */}
                  {selectedElementsList.length > 1 ? (
                    <div className="bg-slate-800 p-3.5 rounded-2xl text-xs space-y-2 border border-slate-700">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black uppercase text-amber-400 flex items-center gap-1">
                          🎯 নির্বাচিত উপাদানসমূহ ({toBengaliDigits(selectedElementsList.length)}টি):
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedElementInfo(null);
                            setSelectedElementsList([]);
                            setSelectAndAskMode(true);
                          }}
                          className="text-xs text-indigo-400 hover:text-indigo-300 font-bold underline cursor-pointer flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          পুনরায় নির্বাচন করুন
                        </button>
                      </div>

                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {selectedElementsList.map((item, idx) => (
                          <div
                            key={item.id || idx}
                            className="p-2 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 truncate">
                              <span className="w-5 h-5 rounded-full bg-amber-500 text-slate-950 font-black text-[10px] flex items-center justify-center shrink-0">
                                {toBengaliDigits(idx + 1)}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-bold text-[10px] shrink-0">
                                {item.role}
                              </span>
                              <span className="font-semibold text-slate-200 truncate">"{item.text}"</span>
                            </div>
                            <span className="text-[10px] text-emerald-400 font-medium shrink-0 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                              {item.section}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-slate-800 p-3.5 rounded-2xl text-xs space-y-2.5 border border-slate-700">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black uppercase text-amber-400 flex items-center gap-1">
                          🎯 নির্বাচিত উপাদান তথ্য:
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedElementInfo(null);
                            setSelectedElementsList([]);
                            setSelectAndAskMode(true);
                          }}
                          className="text-xs text-indigo-400 hover:text-indigo-300 font-bold underline cursor-pointer flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          অন্য উপাদান নির্বাচন
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2.5 py-1 rounded-xl bg-indigo-500/20 text-indigo-300 font-bold text-xs border border-indigo-500/30">
                          {selectedElementInfo?.role || selectedElementsList[0]?.role}
                        </span>
                        <span className="px-2.5 py-1 rounded-xl bg-emerald-500/20 text-emerald-300 font-bold text-xs border border-emerald-500/30">
                          {selectedElementInfo?.section || selectedElementsList[0]?.section}
                        </span>
                        <span className="px-2 py-1 rounded-xl bg-black/40 text-xs font-mono opacity-70">
                          &lt;{selectedElementInfo?.tag || selectedElementsList[0]?.tag}&gt;
                        </span>
                      </div>

                      <p className="font-bold text-slate-100 bg-slate-900 p-2.5 rounded-xl break-words border border-slate-700 text-xs sm:text-sm leading-relaxed">
                        "{selectedElementInfo?.text || selectedElementsList[0]?.text}"
                      </p>
                    </div>
                  )}

                  {/* কাস্টম প্রম্পট টেক্সটএরিয়া */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-black text-slate-200">
                        {selectedElementsList.length > 1
                          ? 'নির্বাচিত উপাদানগুলোর পরিবর্তনের চূড়ান্ত নির্দেশ:'
                          : 'আপনার সুনির্দিষ্ট পরিবর্তনের চূড়ান্ত নির্দেশ:'}
                      </label>
                      {askPromptInput && (
                        <button
                          type="button"
                          onClick={() => setAskPromptInput('')}
                          className="text-[10px] text-rose-400 hover:text-rose-300 font-bold cursor-pointer underline"
                        >
                          মুছে ফেলুন
                        </button>
                      )}
                    </div>
                    <textarea
                      rows={5}
                      autoFocus
                      placeholder={
                        selectedElementsList.length > 1
                          ? 'বাম পাশের ১০০টি প্রিসেটে ক্লিক করুন অথবা নিজে লিখুন...'
                          : 'বাম পাশের ১০০টি প্রিসেট থেকে ক্লিক করুন অথবা নিজে লিখুন (যেমন: এই বাটনের ব্যাকগ্রাউন্ড হালকা সবুজ করুন)...'
                      }
                      value={askPromptInput}
                      onChange={(e) => setAskPromptInput(e.target.value)}
                      className="w-full p-3.5 text-xs sm:text-sm font-semibold bg-slate-800 border border-slate-700 text-white rounded-2xl focus:outline-none focus:ring-2 focus:ring-amber-400 min-h-[140px] leading-relaxed"
                    />
                  </div>
                </div>

                {/* অ্যাকশন বাটনসমূহ */}
                <div className="flex items-center justify-between pt-2.5 border-t border-slate-700 gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedElementInfo(null);
                      setSelectedElementsList([]);
                    }}
                    className="px-4 py-2.5 text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl cursor-pointer transition"
                  >
                    বাতিল
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      let formatted = '';
                      if (selectedElementsList.length > 1) {
                        const itemsDesc = selectedElementsList
                          .map((item, idx) => `${idx + 1}. ${item.role} (<${item.tag}>): "${item.text}" — ${item.section}`)
                          .join('\n');
                        formatted = `🎯 [Select & Ask বহু-উপাদান নির্দেশ - AMH V4.0]\nনির্বাচিত উপাদানসমূহ (${selectedElementsList.length}টি):\n${itemsDesc}\n\n• পরিবর্তন নির্দেশ: ${askPromptInput || 'নির্বাচিত উপাদানগুলোর ডিজাইন ও কার্যকারিতা উন্নয়ন করুন'}`;
                      } else {
                        const targetItem = selectedElementInfo || selectedElementsList[0];
                        formatted = `🎯 [Select & Ask নির্দেশ - AMH V4.0]\n• উপাদান: ${targetItem.role} (<${targetItem.tag}>)\n• সেকশন: ${targetItem.section}\n• বর্তমান টেক্সট: "${targetItem.text}"\n• পরিবর্তন নির্দেশ: ${askPromptInput || 'ডিজাইন ও কার্যকারিতা উন্নয়ন করুন'}`;
                      }

                      const success = await safeCopyToClipboard(formatted);
                      if (success) {
                        setCopiedPrompt(true);
                        try {
                          const primaryText = selectedElementsList.length > 1
                            ? `${selectedElementsList.length}টি উপাদান (${selectedElementsList[0].text.slice(0, 15)}...)`
                            : (selectedElementInfo?.text || selectedElementsList[0]?.text);
                          const newHist = [
                            {
                              id: Date.now(),
                              target: primaryText,
                              instruction: askPromptInput || 'ডিজাইন ও কার্যকারিতা উন্নয়ন',
                              formatted,
                              time: new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' })
                            },
                            ...promptHistory.filter(h => h.target !== primaryText)
                          ].slice(0, 8);
                          setPromptHistory(newHist);
                          localStorage.setItem('amh_select_ask_history', JSON.stringify(newHist));
                        } catch (err) {
                          console.warn('History save error:', err);
                        }

                        setTimeout(() => {
                          setCopiedPrompt(false);
                          setSelectedElementInfo(null);
                          setSelectedElementsList([]);
                          setAskPromptInput('');
                        }, 1500);
                      }
                    }}
                    className={`px-5 py-2.5 text-xs font-black rounded-xl flex items-center gap-2 cursor-pointer shadow-md transition ${
                      copiedPrompt
                        ? 'bg-emerald-600 text-white ring-2 ring-emerald-400'
                        : 'bg-amber-400 hover:bg-amber-500 text-slate-950'
                    }`}
                  >
                    {copiedPrompt ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedPrompt ? 'কপি হয়েছে! চ্যাটে পেস্ট করুন' : 'ফরম্যাটেড নির্দেশ কপি করুন'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {}
      {adminAuthModal.isOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className={`${themeStyles.card} max-w-xs w-full p-5 shadow-2xl space-y-4`}>
            <div className="text-center">
              <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-2 border border-rose-300">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-black text-slate-900">{adminAuthModal.title}</h3>
              <p className="text-xs opacity-75 mt-1 text-slate-600">{adminAuthModal.description}</p>
            </div>

            <form onSubmit={handleConfirmAdminAuth} className="space-y-3">
              <div>
                <input
                  type="password"
                  autoFocus
                  required
                  placeholder="অ্যাডমিন পাসওয়ার্ড দিন"
                  value={adminAuthModal.passwordInput}
                  onChange={(e) => setAdminAuthModal(prev => ({ ...prev, passwordInput: e.target.value, error: '' }))}
                  className={`w-full text-center text-sm font-bold py-2 focus:outline-none ${themeStyles.input}`}
                />
                {adminAuthModal.error && (
                  <p className="text-xs font-bold text-rose-600 text-center mt-1.5 flex items-center justify-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>{adminAuthModal.error}</span>
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAdminAuthModal(prev => ({ ...prev, isOpen: false }))}
                  className="w-1/2 py-2 text-xs font-semibold bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl transition cursor-pointer"
                >
                  বাতিল
                </button>
                <button type="submit" className={`w-1/2 py-2 text-xs font-bold cursor-pointer ${themeStyles.buttonPrimary}`}>
                  নিশ্চিত করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showQrModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className={`${themeStyles.card} max-w-sm w-full p-6 text-center space-y-4`}>
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="text-sm font-bold flex items-center gap-1.5 text-slate-900">
                <QrCode className="w-4 h-4 text-emerald-700" />
                <span>মোবাইল স্ক্যান ও সিঙ্ক</span>
              </h3>
              <button onClick={() => setShowQrModal(false)} className="text-sm opacity-70 hover:opacity-100 cursor-pointer">
                ✕
              </button>
            </div>

            <div className="bg-white p-3 rounded-2xl mx-auto w-fit shadow-md border border-slate-200">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                  `${typeof window !== 'undefined' ? window.location.origin : ''}${typeof window !== 'undefined' ? window.location.pathname : ''}?room=${syncChannelId}`
                )}`}
                alt="QR Code"
                className="w-44 h-44 rounded-lg"
              />
            </div>

            <button
              onClick={handleCopyShareLink}
              className={`w-full py-2.5 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer rounded-xl shadow-md transition ${themeStyles.buttonPrimary}`}
            >
              {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedLink ? 'কপি হয়েছে' : 'লিংক কপি'}</span>
            </button>
          </div>
        </div>
      )}

      {}
      <nav
        data-select-ask-ignore="true"
        aria-label="Fixed Bottom Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-emerald-900/95 border-t border-emerald-800 text-white shadow-[0_-4px_20px_rgba(0,0,0,0.22)] backdrop-blur-md transition-all duration-300"
      >
        <div className="max-w-7xl mx-auto px-1 sm:px-4">
          <div className="grid grid-cols-6 items-center gap-0.5 sm:gap-2 py-1 sm:py-2">
            {/* ১. নতুন সিরিয়াল */}
            <button
              type="button"
              onClick={() => setActiveTab('register')}
              className={`flex flex-col items-center justify-center py-1 sm:py-1.5 px-0.5 sm:px-2 rounded-xl transition cursor-pointer select-none ${
                activeTab === 'register'
                  ? 'bg-white text-emerald-950 font-black shadow-sm ring-1 ring-emerald-400'
                  : 'hover:bg-white/15 text-white/90 hover:text-white'
              }`}
            >
              <Plus className={`w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0 mb-0.5 ${activeTab === 'register' ? 'text-emerald-700' : 'text-emerald-300'}`} />
              <span className="text-[8.5px] sm:text-xs leading-tight font-bold tracking-tight truncate max-w-full">
                {t.navRegister}
              </span>
            </button>

            {/* ২. লাইভ কিউ */}
            <button
              type="button"
              onClick={() => setActiveTab('queue')}
              className={`flex flex-col items-center justify-center py-1 sm:py-1.5 px-0.5 sm:px-2 rounded-xl transition cursor-pointer select-none relative ${
                activeTab === 'queue'
                  ? 'bg-white text-cyan-950 font-black shadow-sm ring-1 ring-cyan-400'
                  : 'hover:bg-white/15 text-white/90 hover:text-white'
              }`}
            >
              <div className="relative">
                <Users className={`w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0 mb-0.5 ${activeTab === 'queue' ? 'text-cyan-700' : 'text-cyan-300'}`} />
                {activeLiveQueueCount > 0 && (
                  <span className="absolute -top-1.5 -right-3 bg-cyan-400 text-slate-950 font-mono text-[8px] sm:text-[9px] font-black px-1 rounded-full leading-tight shadow-xs">
                    {toBengaliDigits(activeLiveQueueCount)}
                  </span>
                )}
              </div>
              <span className="text-[8.5px] sm:text-xs leading-tight font-bold tracking-tight truncate max-w-full">
                {t.navQueue}
              </span>
            </button>

            {/* ৩. Patient ID */}
            <button
              type="button"
              onClick={() => setActiveTab('patientId')}
              className={`flex flex-col items-center justify-center py-1 sm:py-1.5 px-0.5 sm:px-2 rounded-xl transition cursor-pointer select-none relative ${
                activeTab === 'patientId'
                  ? 'bg-white text-teal-950 font-black shadow-sm ring-1 ring-teal-400'
                  : 'hover:bg-white/15 text-white/90 hover:text-white'
              }`}
            >
              <div className="relative">
                <UserCheck className={`w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0 mb-0.5 ${activeTab === 'patientId' ? 'text-teal-700' : 'text-teal-300'}`} />
                {allPatientIdRecords.length > 0 && (
                  <span className="absolute -top-1.5 -right-3.5 bg-teal-400 text-slate-950 font-mono text-[8px] sm:text-[9px] font-black px-1 rounded-full leading-tight shadow-xs">
                    {toBengaliDigits(allPatientIdRecords.length)}
                  </span>
                )}
              </div>
              <span className="text-[8.5px] sm:text-xs leading-tight font-bold tracking-tight truncate max-w-full">
                {t.navPatientId}
              </span>
            </button>

            {/* ৪. রিপোর্ট */}
            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className={`flex flex-col items-center justify-center py-1 sm:py-1.5 px-0.5 sm:px-2 rounded-xl transition cursor-pointer select-none ${
                activeTab === 'reports'
                  ? 'bg-white text-amber-950 font-black shadow-sm ring-1 ring-amber-400'
                  : 'hover:bg-white/15 text-white/90 hover:text-white'
              }`}
            >
              <FileSpreadsheet className={`w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0 mb-0.5 ${activeTab === 'reports' ? 'text-amber-700' : 'text-amber-300'}`} />
              <span className="text-[8.5px] sm:text-xs leading-tight font-bold tracking-tight truncate max-w-full">
                {t.navReports}
              </span>
            </button>

            {/* ৫. টিম ও সিঙ্ক */}
            <button
              type="button"
              onClick={() => setActiveTab('team')}
              className={`flex flex-col items-center justify-center py-1 sm:py-1.5 px-0.5 sm:px-2 rounded-xl transition cursor-pointer select-none ${
                activeTab === 'team'
                  ? 'bg-white text-rose-950 font-black shadow-sm ring-1 ring-rose-400'
                  : 'hover:bg-white/15 text-white/90 hover:text-white'
              }`}
            >
              <ShieldCheck className={`w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0 mb-0.5 ${activeTab === 'team' ? 'text-rose-700' : 'text-rose-300'}`} />
              <span className="text-[8.5px] sm:text-xs leading-tight font-bold tracking-tight truncate max-w-full">
                {t.navTeam}
              </span>
            </button>

            {/* ৬. সেটিংস */}
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`flex flex-col items-center justify-center py-1 sm:py-1.5 px-0.5 sm:px-2 rounded-xl transition cursor-pointer select-none ${
                activeTab === 'settings'
                  ? 'bg-white text-purple-950 font-black shadow-sm ring-1 ring-purple-400'
                  : 'hover:bg-white/15 text-white/90 hover:text-white'
              }`}
            >
              <Palette className={`w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0 mb-0.5 ${activeTab === 'settings' ? 'text-purple-700' : 'text-emerald-300'}`} />
              <span className="text-[8.5px] sm:text-xs leading-tight font-bold tracking-tight truncate max-w-full">
                {t.navSettings}
              </span>
            </button>
          </div>
        </div>
      </nav>
    </div>
  );
}