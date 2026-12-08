import { createServer, request } from 'node:http'

/** Loopback is a browser-trusted context for the mocked speech journey, without TLS exceptions. */
export default async function setup() {
  const upstream = new URL(process.env.E2E_BASE_URL ?? 'http://frontend:5173')
  const server = createServer((incoming, outgoing) => {
    const proxy = request(
      new URL(incoming.url ?? '/', upstream),
      {
        method: incoming.method,
        headers: incoming.headers,
      },
      (response) => {
        outgoing.writeHead(response.statusCode ?? 502, response.headers)
        response.pipe(outgoing)
      },
    )
    proxy.on('error', () => {
      outgoing.writeHead(502)
      outgoing.end('Test upstream unavailable')
    })
    incoming.pipe(proxy)
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(4173, '127.0.0.1', resolve)
  })
  return () =>
    new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    )
}
