// Shared shapes for the in-app user guide (/guide). One GuideChapter per module.
export interface GuideText { uz: string; ru: string; en: string }
export interface GuidePin { n: number; x: number; y: number; text: GuideText }
export interface GuideShot { src: string; caption: GuideText; pins: GuidePin[] }
export interface GuideTopic {
  id: string
  href: string
  title: GuideText
  where: GuideText
  intro: GuideText
  steps: GuideText[]
  shots: GuideShot[]
  tips: GuideText[]
}
export interface GuideChapter {
  id: string
  title: GuideText
  flowTitle: GuideText
  intro: GuideText
  flow: { topic: string; text: GuideText }[]
  topics: GuideTopic[]
}
