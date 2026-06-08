import http from 'k6/http'
import { sleep, group, check } from 'k6'
import { Trend, Rate, Counter } from 'k6/metrics'

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3030'
const EMAIL = __ENV.EMAIL
const PASSWORD = __ENV.PASSWORD

/**
 * =========================
 * CUSTOM METRICS
 * =========================
 */

// Duración por endpoint
const login_duration = new Trend('login_duration')
const me_duration = new Trend('me_duration')
const center_duration = new Trend('center_duration')
const event_duration = new Trend('event_duration')
const session_duration = new Trend('session_duration')
const user_duration = new Trend('user_duration')
const profile_duration = new Trend('profile_duration')
const invitation_duration = new Trend('invitation_duration')
const attendance_duration = new Trend('attendance_duration')

// Error rate por endpoint
const login_error_rate = new Rate('login_error_rate')
const me_error_rate = new Rate('me_error_rate')
const center_error_rate = new Rate('center_error_rate')
const event_error_rate = new Rate('event_error_rate')
const session_error_rate = new Rate('session_error_rate')
const user_error_rate = new Rate('user_error_rate')
const profile_error_rate = new Rate('profile_error_rate')
const invitation_error_rate = new Rate('invitation_error_rate')
const attendance_error_rate = new Rate('attendance_error_rate')

// Total requests
const total_requests = new Counter('total_requests')

export const options = {
  stages: [
    { duration: '30s', target: 50 },
    { duration: '2m', target: 10000 },
    { duration: '30s', target: 0 },
  ],

  thresholds: {
    // Globales
    http_req_duration: ['p(95)<1000'],
    http_req_failed: ['rate<0.05'],

    // Built-in metrics con tags
    'http_req_duration{endpoint:login}': ['p(95)<1500'],
    'http_req_duration{endpoint:me}': ['p(95)<500'],

    // Duración custom
    login_duration: ['p(95)<1500'],
    me_duration: ['p(95)<500'],
    center_duration: ['p(95)<700'],
    event_duration: ['p(95)<700'],
    session_duration: ['p(95)<700'],
    user_duration: ['p(95)<700'],
    profile_duration: ['p(95)<700'],
    invitation_duration: ['p(95)<700'],
    attendance_duration: ['p(95)<700'],

    // Error rates custom
    login_error_rate: ['rate<0.01'],
    me_error_rate: ['rate<0.01'],
    center_error_rate: ['rate<0.01'],
    event_error_rate: ['rate<0.01'],
    session_error_rate: ['rate<0.01'],
    user_error_rate: ['rate<0.01'],
    profile_error_rate: ['rate<0.01'],
    invitation_error_rate: ['rate<0.01'],
    attendance_error_rate: ['rate<0.01'],
  },
}

/**
 * =========================
 * HELPERS
 * =========================
 */

function trackRequest({
                        name,
                        method = 'GET',
                        url,
                        body = null,
                        headers = {},
                        durationMetric,
                        errorMetric,
                        expectedStatus = 200,
                        tags = {},
                      }) {
  let res

  if (method === 'GET') {
    res = http.get(url, {
      headers,
      tags,
    })
  } else {
    res = http.post(url, body, {
      headers,
      tags,
    })
  }

  total_requests.add(1)

  durationMetric.add(res.timings.duration)

  const success = check(res, {
    [`${name} status ${expectedStatus}`]: (r) =>
      r.status === expectedStatus,
  })

  errorMetric.add(!success)

  return res
}

/**
 * =========================
 * AUTH
 * =========================
 */

function authenticate(email, password) {
  const res = trackRequest({
    name: 'login',
    method: 'POST',
    url: `${BASE_URL}/api/auth/local/login`,
    body: JSON.stringify({ email, password }),
    headers: {
      'Content-Type': 'application/json',
    },
    durationMetric: login_duration,
    errorMetric: login_error_rate,
    expectedStatus: 200,
    tags: {
      endpoint: 'login',
    },
  })

  check(res, {
    'login returns token': (r) => !!r.json('accessToken'),
  })

  return res.json('accessToken')
}

/**
 * =========================
 * SETUP
 * =========================
 */

export function setup() {
  if (!EMAIL || !PASSWORD) {
    throw new Error(
      'EMAIL y PASSWORD son requeridos.\n' +
      'Ejemplo:\n' +
      'k6 run -e EMAIL=user@mail.com -e PASSWORD=pass test.js'
    )
  }

  const token = authenticate(EMAIL, PASSWORD)

  return { token }
}

/**
 * =========================
 * TEST
 * =========================
 */

export default function (data) {
  const { token } = data

  const authHeaders = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }

  group('user info', () => {
    trackRequest({
      name: 'me',
      url: `${BASE_URL}/api/auth/me`,
      headers: authHeaders,
      durationMetric: me_duration,
      errorMetric: me_error_rate,
      tags: { endpoint: 'me' },
    })
  })

  group('centers list', () => {
    trackRequest({
      name: 'center',
      url: `${BASE_URL}/api/center`,
      headers: authHeaders,
      durationMetric: center_duration,
      errorMetric: center_error_rate,
      tags: { endpoint: 'center' },
    })
  })

  group('workshops list', () => {
    trackRequest({
      name: 'event',
      url: `${BASE_URL}/api/event`,
      headers: authHeaders,
      durationMetric: event_duration,
      errorMetric: event_error_rate,
      tags: { endpoint: 'event' },
    })
  })

  group('sessions list', () => {
    trackRequest({
      name: 'session',
      url: `${BASE_URL}/api/session`,
      headers: authHeaders,
      durationMetric: session_duration,
      errorMetric: session_error_rate,
      tags: { endpoint: 'session' },
    })
  })

  group('users list', () => {
    trackRequest({
      name: 'user',
      url: `${BASE_URL}/api/user`,
      headers: authHeaders,
      durationMetric: user_duration,
      errorMetric: user_error_rate,
      tags: { endpoint: 'user' },
    })
  })

  group('profiles list', () => {
    trackRequest({
      name: 'profile',
      url: `${BASE_URL}/api/profile`,
      headers: authHeaders,
      durationMetric: profile_duration,
      errorMetric: profile_error_rate,
      tags: { endpoint: 'profile' },
    })
  })

  group('invitations list', () => {
    trackRequest({
      name: 'invitation',
      url: `${BASE_URL}/api/invitation`,
      headers: authHeaders,
      durationMetric: invitation_duration,
      errorMetric: invitation_error_rate,
      tags: { endpoint: 'invitation' },
    })
  })

  group('attendance list', () => {
    trackRequest({
      name: 'attendance',
      url: `${BASE_URL}/api/attendance`,
      headers: authHeaders,
      durationMetric: attendance_duration,
      errorMetric: attendance_error_rate,
      tags: { endpoint: 'attendance' },
    })
  })

  sleep(1)
}
