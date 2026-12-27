# /etc/nginx/sites-available/freemathcamp.app
# The web app (the `web` service in docker-compose.prod.yml), with www sent to the apex.
#
# The certificate must exist before DNS points here: the site sends HSTS, so a browser
# that has visited before refuses any connection without a valid one. While DNS is still
# elsewhere, issue it with a DNS challenge:
#   sudo certbot certonly --manual --preferred-challenges dns \
#     -d freemathcamp.app -d www.freemathcamp.app
# Once DNS points here, switch renewal to nginx so it happens unattended:
#   sudo certbot certonly --nginx --cert-name freemathcamp.app --force-renewal \
#     -d freemathcamp.app -d www.freemathcamp.app
upstream freemathcamp_web {
    server 127.0.0.1:4005;
    keepalive 32;
}

# Optimised images (/_next/image). The container's filesystem is read-only, so Next.js
# resizes on every request it sees; this cache means it sees each size once.
proxy_cache_path /var/lib/nginx/freemathcamp-web-images levels=1:2
    keys_zone=freemathcamp_web_images:5m max_size=200m inactive=30d use_temp_path=off;

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name freemathcamp.app;

    ssl_certificate /etc/letsencrypt/live/freemathcamp.app/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/freemathcamp.app/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    access_log /var/log/nginx/freemathcamp-web.access.log;
    error_log /var/log/nginx/freemathcamp-web.error.log;

    # Same value the site has always sent.
    add_header Strict-Transport-Security "max-age=63072000" always;

    client_max_body_size 1m;

    proxy_http_version 1.1;
    proxy_set_header Host $host;
    # The web app passes this address to the API for rate limiting (apps/web/src/proxy.ts).
    # Set both from the connection, never appended to what the client sent.
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header Connection "";

    proxy_read_timeout 60s;
    proxy_send_timeout 60s;
    proxy_connect_timeout 5s;

    location / {
        # Pages stream: the prerendered shell first, then the signed-in parts.
        proxy_buffering off;
        proxy_pass http://freemathcamp_web;
    }

    location = /_next/image {
        proxy_cache freemathcamp_web_images;
        # Next.js answers with Vary: Accept, and nginx keeps one copy per format.
        proxy_cache_key $request_uri;
        proxy_cache_lock on;
        proxy_cache_use_stale error timeout updating http_500 http_502 http_503 http_504;
        proxy_pass http://freemathcamp_web;
    }
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name www.freemathcamp.app;

    ssl_certificate /etc/letsencrypt/live/freemathcamp.app/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/freemathcamp.app/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    add_header Strict-Transport-Security "max-age=63072000" always;

    return 308 https://freemathcamp.app$request_uri;
}

server {
    listen 80;
    listen [::]:80;
    server_name freemathcamp.app www.freemathcamp.app;

    return 308 https://freemathcamp.app$request_uri;
}
