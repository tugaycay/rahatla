import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const HERE = import.meta.dirname;
const DIST = join(HERE, 'dist');

// Oyun yalnızca kendi adresine bağlanabilir: fotoğrafın dışarı gitmesini tarayıcı da engeller.
const CSP = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:", "connect-src 'self' blob: data:", "worker-src 'self' blob:",
  "form-action 'none'", "base-uri 'self'",
].join('; ');

function filesIn(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory() ? filesIn(join(folder, f.name)) : [join(folder, f.name)]);
}

/** Derlemeye güvenlik kuralını ve internetsiz çalışma listesini ekler. */
function release(): Plugin {
  return {
    name: 'rahatla-release',
    apply: 'build',
    transformIndexHtml: (html) => html.replace('<head>', `<head>\n<meta http-equiv="Content-Security-Policy" content="${CSP}">`),
    closeBundle() {
      const files = filesIn(DIST).filter((f) => !f.endsWith('sw.js'));
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(f));
      const list = ['./', ...files.map((f) => relative(DIST, f).split('\\').join('/'))];
      const worker = readFileSync(join(HERE, 'tools/sw.js'), 'utf8')
        .replace('__SURUM__', hash.digest('hex').slice(0, 12))
        .replace("['__DOSYALAR__']", JSON.stringify(list));
      writeFileSync(join(DIST, 'sw.js'), worker);
    },
  };
}

/** Yalnızca geliştirmede: kafa ölçüm sayfasının sonucunu dosyaya yazar. */
function headRecorder(): Plugin {
  return {
    name: 'rahatla-heads',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__heads', (req, res) => {
        let body = '';
        req.on('data', (part) => (body += part));
        req.on('end', () => {
          const file = join(HERE, 'src/face/heads.json');
          const next = JSON.stringify(JSON.parse(body));
          // Aynı sonucu yeniden yazmak sayfayı sonsuz yenileme döngüsüne sokar.
          if (readFileSync(file, 'utf8') !== next) writeFileSync(file, next);
          res.end('ok');
        });
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [release(), headRecorder()],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
