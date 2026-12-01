FROM node:24-alpine AS assets
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json vite.config.ts ./
COPY resources/js ./resources/js
RUN npm run build

FROM php:8.4-cli-bookworm AS php-base
RUN apt-get update && apt-get install -y --no-install-recommends libpq-dev libzip-dev libonig-dev libicu-dev unzip \
    && docker-php-ext-install mbstring intl pdo_pgsql zip \
    && rm -rf /var/lib/apt/lists/*
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
WORKDIR /var/www/html

FROM php-base AS dependencies
COPY composer.json composer.lock ./
RUN composer install --no-dev --prefer-dist --no-interaction --no-progress --no-scripts

FROM php-base
COPY . .
COPY --from=dependencies /var/www/html/vendor ./vendor
COPY --from=assets /app/public/build ./public/build
RUN mkdir -p storage/logs storage/framework/cache/data storage/framework/sessions storage/framework/views bootstrap/cache \
    && chown -R www-data:www-data storage bootstrap/cache \
    && php artisan package:discover --ansi
ENV APP_ENV=production APP_DEBUG=false DB_CONNECTION=pgsql HASH_DRIVER=bcrypt SESSION_DRIVER=file CACHE_STORE=file
EXPOSE 10000
CMD ["sh", "-c", "php artisan migrate --force && php artisan db:seed --force && php -S 0.0.0.0:${PORT:-10000} -t public public/router.php"]
