const express = require('express');
const http = require('http');
const https = require('https');
const path = require('path');

const app = express();
// پلتفرم Render پورت را به صورت خودکار از طریق محیط به برنامه تزریق می‌کند
const PORT = process.env.PORT || 10000; 
const TARGET_DOMAIN = process.env.TARGET_DOMAIN;

// ۱. بخش ضد-شناسایی (Stealth Mode) - نمایش فروشگاه روی مسیرهای عمومی
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/index.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ۲. بخش ریلی و پروکسی ترافیک XHTTP به سمت سرور اصلی شما
app.all('*', (req, res) => {
    // اگر متغیر TARGET_DOMAIN ست نشده باشد، یک ارور عادی وب‌سایت‌ها داده می‌شود
    if (!TARGET_DOMAIN) {
        return res.status(503).contentType('text/html').send('<h1>503 Service Unavailable</h1>');
    }

    try {
        const targetUrl = new URL(req.url, TARGET_DOMAIN);
        const isHttps = targetUrl.protocol === 'https:';
        const httpClient = isHttps ? https : http;

        // کلون کردن و تمیزکاری هدرها برای مخفی ماندن هویت تونل
        const headers = { ...req.headers };
        delete headers['host'];
        delete headers['x-forwarded-for'];
        delete headers['x-forwarded-proto'];
        delete headers['x-forwarded-ssl'];
        delete headers['x-real-ip'];
        delete headers['cf-connecting-ip'];

        // تنظیمات درخواست پروکسی
        const proxyOptions = {
            method: req.method,
            headers: headers,
            rejectUnauthorized: false // برای جلوگیری از به وجود آمدن خطای SSL با سرورهای پشت کلادفلر
        };

        const proxyReq = httpClient.request(targetUrl.href, proxyOptions, (proxyRes) => {
            // هدرها و استاتوس کد سرور مقصد را به کلاینت کپی کن
            res.writeHead(proxyRes.statusCode, proxyRes.headers);
            // لوله‌کشی (Pipe) پاسخ سرور مقصد به کلاینت شما
            proxyRes.pipe(res);
        });

        // مدیریت خطاهای احتمالی شبکه بدون کرش کردن سرور
        proxyReq.on('error', (err) => {
            if (!res.headersSent) {
                res.status(502).send('Bad Gateway');
            }
        });

        // لوله‌کشی ترافیک ورودی (دیتاهای کلاینت) به سمت سرور مقصد
        req.pipe(proxyReq);

    } catch (error) {
        if (!res.headersSent) {
            res.status(500).send('Internal Server Error');
        }
    }
});

app.listen(PORT, () => {
    console.log(`Stealth Relay running perfectly on port ${PORT}`);
});