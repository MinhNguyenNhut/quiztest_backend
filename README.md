<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## AI quiz generation

AI quiz generation uses Gemini's free-tier API. Set these server-side environment
variables before starting the backend:

- `GEMINI_API_KEY` — create a key in [Google AI Studio](https://aistudio.google.com/app/apikey). Keep this secret on the server; never place it in frontend environment variables.
- `AI_MODEL` — Gemini model name, defaulting to `gemini-2.5-flash`.
- `AI_FALLBACK_MODELS` — optional comma-separated model IDs to try if the primary model times out or is unavailable. If unset, the backend tries a built-in sequence of Flash and other text-generation models. Override it with models supported by your API key; see [Gemini models](https://ai.google.dev/gemini-api/docs/models).
- `AI_TIMEOUT_MS` — per-model timeout, default `45000`.
- `AI_TOTAL_TIMEOUT_MS` — maximum time for the complete fallback chain, default `90000`.

The authenticated `POST /ai/quiz/generate` endpoint is limited to 10 requests per
user per hour per backend process. Gemini free-tier quotas and model availability
can change; configure a model available to your API key.

The AI quiz page requests all supported question types by default and balances
the requested types across the selected question count. Images can be uploaded
in the question editor; the frontend converts them to Base64 data URIs and saves
them as text in the question's `content.html` (Base64 is encoding, not
encryption), without using file or object storage. Uploads are limited to 2 MB
per image. PDF question extraction accepts files up to 50 MB and 200 pages,
scans the full document in bounded AI batches, and extracts all detected
questions regardless of the selected count or types. Only AI-selected diagram,
chart, or illustration regions are cropped from the original PDF and embedded
with their related questions; full-page question lists and formula text are not
embedded as images. When a PDF clearly contains multiple exams, questions are
grouped by the exam title into separate quiz drafts; parts sharing the same exam
title remain together. Answer keys and solution guides are treated as references,
not question sources, and repeated question text within the same exam is
deduplicated. The backend accepts JSON
bodies up to 75 MB on the PDF extraction endpoint for the bounded page-text and
image payloads; other JSON endpoints remain limited to 10 MB. AI-generated and
editor-entered math uses plain notation such
as `x^2`, `x_1`, `(a+b)/(c+d)`, `sqrt(x)`, `root(3,x)`, `log_2(x)`, and
`sin(θ)`. The editor includes templates and sample formulas for powers, roots,
algebra, geometry, logarithms, trigonometry, coordinate geometry, sequences,
and calculus, and saves the formatted result as HTML.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
