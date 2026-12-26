# URL Shortener Service (Upgraded)

> A full-stack URL shortener application featuring a sleek UI, click analytics, custom aliases, and rate limiting.

**Live service:** [LinkLite](https://nvln.pages.dev/) — compact free domain, 4–5 character automatic codes, persistent D1 mappings, real redirects and analytics. The original workers.dev links remain supported. New links are created only when the full resulting URL is shorter than its destination. Browser-tested creation, redirect and click counts.

**Static preview:** [Browser-only demo](https://naveen798933.github.io/url-shortner/) — a separate local-only demonstration.

See [Worker build, tests and deployment](worker/README.md). The original Express/MongoDB implementation remains available below.

## Original Express/MongoDB implementation

## Features
- **Modern UI**: A responsive, beautifully designed frontend interface.
- **Custom Aliases**: Choose your own custom links (e.g. `http://localhost:5000/my-custom-link`).
- **Click Analytics**: Track how many times your short links are visited.
- **Rate Limiting**: Built-in API abuse protection (100 requests / 15 minutes).

## Quick Start

```bash
# Install dependencies
npm install

# Run the development server
npm run dev

# Or run in production
npm start
```

## Setup & Configuration

Copy `.env.example` to `.env` locally, or set these keys in your hosting dashboard:

- `MONGO_URI`: MongoDB connection URI (keep it secret).
- `BASE_URL`: Public origin of this service (e.g. `https://your-service.onrender.com`).
- `PORT`: Platform-provided port, default `5000`.

For Node hosting, use `npm ci` as the build command and `npm start` as the start command. Set the health check path to `/healthz`. GitHub Pages is not a suitable host for this server-backed app.

## API Endpoints

### 1. Create a Short URL
**POST** `/api/url/shorten`
```json
// Request Body
{ 
  "longUrl": "https://www.example.com",
  "customAlias": "my-alias" // (Optional)
}

// Response
{
  "urlCode": "my-alias",
  "longUrl": "https://www.example.com",
  "shortUrl": "http://localhost:5000/my-alias",
  "clicks": 0
}
```

### 2. Get URL Stats
**GET** `/api/url/stats/:code`
Returns the current statistics for a given short code, including the number of clicks.
