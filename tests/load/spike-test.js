import http from 'k6/http'
import { sleep, group, check } from 'k6'
import { Trend, Rate, Counter } from 'k6/metrics'

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3030'
const EMAIL = __ENV.EMAIL
const PASSWORD = __ENV.PASSWORD

const login_duration = new Trend('login_duration')
const login_error_rate = new Rate('login_error_rate')
const total_requests = new Counter('total_requests')
const duration_metric = new Trend('duration_metric')
const error_metric = new Rate('error_rate')
export const options = {
  stages: [
    { duration: '10s', target: 10 },
    { duration: '1m', target: 1000}


  ]
}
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
export default function (data) {
  const { token } = data
  const authHeaders = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }

  //targeted endpoint
  // attendance/mark/:enrollmentId
  const enrollmentId = 1
  trackRequest({
      name:"mark attendance",
    headers: authHeaders,
    method: 'POST',
    url: `${BASE_URL}/api/attendance/mark/${enrollmentId}`,
    durationMetric: duration_metric,
    errorMetric: error_metric,
    expectedStatus: 200,
    tags: {
      endpoint: 'attendance/mark/:enrollmentId',
    },

  })
}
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
