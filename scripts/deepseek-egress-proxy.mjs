import { createServer } from 'node:http';
import { connect } from 'node:net';

const host = 'api.deepseek.com';
const proxy = createServer({ headersTimeout: 5_000 }, (_request, response) => {
  response.writeHead(405, { Allow: 'CONNECT' }).end();
});

proxy.on('connect', (request, client, head) => {
  client.on('error', () => client.destroy());
  if (request.url !== host + ':443') {
    client.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    return;
  }

  const upstream = connect({ host, port: 443 });
  let connected = false;
  const deadline = setTimeout(() => upstream.destroy(new Error('Connection timeout')), 8_000);
  upstream.once('connect', () => {
    connected = true;
    clearTimeout(deadline);
    client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (head.length) upstream.write(head);
    client.pipe(upstream).pipe(client);
    client.setTimeout(45_000, () => client.destroy());
  });
  upstream.once('error', () => {
    if (connected) client.destroy();
    else client.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n');
  });
  upstream.once('close', () => clearTimeout(deadline));
  client.once('close', () => upstream.destroy());
});

proxy.maxConnections = 64;
proxy.listen(8186, '127.0.0.1');
