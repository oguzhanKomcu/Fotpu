/**
 * Uygulamanın iş kuralı limitleri.
 * Backend'deki Combince.Shared.Core/Contracts/BusinessRules.cs ile BİREBİR aynı tutulmalı.
 * İstemci aynı kuralları önceden uygular: kullanıcı yükleme/gönderme beklemeden hatayı görür, sunucu boşuna yorulmaz.
 */
export const RULES = {
  posts: {
    descriptionMaxLength: 2200,
    maxTags: 10,
    tagMaxLength: 30,
  },
  media: {
    imageMaxBytes: 15 * 1024 * 1024,
    videoMaxBytes: 100 * 1024 * 1024,
    videoMaxSeconds: 60,
    videoMinSeconds: 1,
    imageMinEdge: 320,
    /** İstemci yüklemeden önce resmi bu boyuta indirir: 12MP fotoğraf ~4MB yerine ~400KB gider. */
    uploadMaxEdge: 2048,
    uploadJpegQuality: 0.85,
    minAspectRatio: 0.5,
    maxAspectRatio: 2.0,
  },
  ratings: {
    min: 1,
    max: 10,
    step: 0.5,
  },
  comments: {
    contentMaxLength: 500,
  },
} as const;

export type Audience = 0 | 1 | 2;
export const AUDIENCE = {
  unisex: 0 as Audience,
  women: 1 as Audience,
  men: 2 as Audience,
};
