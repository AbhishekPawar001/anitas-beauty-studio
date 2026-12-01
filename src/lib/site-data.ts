import type { Payload } from 'payload'
import { buildMenu, toImg, type Img, type Menu } from './menu'
import { toOfferRules, type OfferRule } from './pricing'

/* Loads everything the public pages need from the database. Takes the Payload instance (rather than
   importing the config) so it can also be used inside Payload endpoints without a circular import. */

export type Link = { label: string; link: string }

export type Settings = {
  studioName: string
  whatsapp: string
  phoneDisplay: string
  address: string
  mapsLink: string
  hours: string
  replyPromise: string
  homeVisitFee: number
  homeVisitFreeAbove: number
  homeVisitHours: string
  homeVisitArea: string
  slots: string[]
  noticeHours: number
  bookingDays: number
  nav: Link[]
  bookButton: Link | null
  footerBlurb: string
  footerLinks: Link[]
  footerHours: string[]
  socialLinks: { label: string; link: string | null }[]
  defaultDescription: string
  shareImage: Img
}

export type SiteData = { settings: Settings; menu: Menu; offers: OfferRule[] }

const links = (arr: any): Link[] => (Array.isArray(arr) ? arr.filter((x) => x?.label && x?.link).map((x) => ({ label: x.label, link: x.link })) : [])

function toSettings(s: any): Settings {
  return {
    studioName: s.studioName ?? "Anita's Beauty Studio",
    whatsapp: s.whatsapp ?? '',
    phoneDisplay: s.phoneDisplay ?? '',
    address: s.address ?? '',
    mapsLink: s.mapsLink ?? '',
    hours: s.hours ?? '',
    replyPromise: s.replyPromise ?? '',
    homeVisitFee: s.homeVisitFee ?? 0,
    homeVisitFreeAbove: s.homeVisitFreeAbove ?? 0,
    homeVisitHours: s.homeVisitHours ?? '',
    homeVisitArea: s.homeVisitArea ?? '',
    slots: (s.slots ?? []).map((x: any) => x.time).filter(Boolean),
    noticeHours: s.noticeHours ?? 2,
    bookingDays: s.bookingDays ?? 7,
    nav: links(s.nav),
    bookButton: s.bookButton?.label && s.bookButton?.link ? { label: s.bookButton.label, link: s.bookButton.link } : null,
    footerBlurb: s.footerBlurb ?? '',
    footerLinks: links(s.footerLinks),
    footerHours: (s.footerHours ?? []).map((x: any) => x.text).filter(Boolean),
    socialLinks: (s.socialLinks ?? []).filter((x: any) => x?.label).map((x: any) => ({ label: x.label, link: x.link || null })),
    defaultDescription: s.defaultDescription ?? '',
    shareImage: toImg(s.shareImage),
  }
}

export async function loadSiteData(payload: Payload): Promise<SiteData> {
  const [settings, categories, services, offers] = await Promise.all([
    payload.findGlobal({ slug: 'settings', depth: 1 }),
    payload.find({ collection: 'categories', sort: '_order', limit: 0, depth: 1, pagination: false }),
    payload.find({ collection: 'services', sort: '_order', limit: 0, depth: 1, pagination: false }),
    payload.find({ collection: 'offers', where: { active: { equals: true } }, limit: 0, depth: 0, pagination: false, overrideAccess: true }),
  ])
  const menu = buildMenu(categories.docs, services.docs)
  return { settings: toSettings(settings), menu, offers: toOfferRules(offers.docs, menu) }
}

/** Live values for {price:ID}, {services}, {categories}, {fee}, {freeAbove} in page text. */
export function tokenValues(site: SiteData) {
  const prices: Record<string, number> = {}
  for (const l of site.menu.lines) prices[l.id] = l.price
  return {
    prices,
    services: site.menu.lines.length,
    categories: site.menu.categories.length,
    fee: site.settings.homeVisitFee,
    freeAbove: site.settings.homeVisitFreeAbove,
  }
}
