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

/** Logo and icon addresses (Website → Logo & icons), falling back to the original files in public\assets. */
export type Brand = {
  logo: string
  logoDark: string
  iconSvg: string | null
  icon32: string
  icon180: string
  icon192: string
  icon512: string
  /** Android home-screen icon with safe margins (the original has its own; an uploaded icon is reused). */
  iconMaskable: string
}

const ORIGINAL_BRAND: Brand = {
  iconMaskable: '/assets/favicon/maskable-icon-512x512.png',
  logo: '/assets/brand/logo-horizontal.svg',
  logoDark: '/assets/brand/logo-horizontal-dark.svg',
  iconSvg: '/assets/favicon/favicon.svg',
  icon32: '/assets/favicon/favicon-32x32.png',
  icon180: '/assets/favicon/apple-touch-icon.png',
  icon192: '/assets/favicon/android-chrome-192x192.png',
  icon512: '/assets/favicon/android-chrome-512x512.png',
}

function toBrand(b: any): Brand {
  const url = (f: any) => (f && typeof f === 'object' && f.url ? (f.url as string) : null)
  const size = (f: any, name: string) => (f && typeof f === 'object' ? (f.sizes?.[name]?.url as string | undefined) ?? null : null)
  const icon = b?.icon && typeof b.icon === 'object' ? b.icon : null
  return {
    logo: url(b?.logo) ?? ORIGINAL_BRAND.logo,
    logoDark: url(b?.logoDark) ?? ORIGINAL_BRAND.logoDark,
    // An uploaded icon replaces every original icon, including the SVG one.
    iconSvg: icon ? null : ORIGINAL_BRAND.iconSvg,
    icon32: size(icon, 'icon32') ?? ORIGINAL_BRAND.icon32,
    icon180: size(icon, 'icon180') ?? ORIGINAL_BRAND.icon180,
    icon192: size(icon, 'icon192') ?? ORIGINAL_BRAND.icon192,
    icon512: size(icon, 'icon512') ?? ORIGINAL_BRAND.icon512,
    iconMaskable: size(icon, 'icon512') ?? ORIGINAL_BRAND.iconMaskable,
  }
}

/** The logos and icons from Website → Logo & icons (with the original files as fallback). */
export const loadBrand = async (payload: Payload): Promise<Brand> => toBrand(await payload.findGlobal({ slug: 'branding', depth: 1 }))

export type SiteData = { settings: Settings; brand: Brand; menu: Menu; offers: OfferRule[] }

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
  const [settings, branding, categories, services, offers] = await Promise.all([
    payload.findGlobal({ slug: 'settings', depth: 1 }),
    payload.findGlobal({ slug: 'branding', depth: 1 }),
    payload.find({ collection: 'categories', sort: '_order', limit: 0, depth: 1, pagination: false }),
    payload.find({ collection: 'services', sort: '_order', limit: 0, depth: 1, pagination: false }),
    payload.find({ collection: 'offers', where: { active: { equals: true } }, limit: 0, depth: 0, pagination: false, overrideAccess: true }),
  ])
  const menu = buildMenu(categories.docs, services.docs)
  return { settings: toSettings(settings), brand: toBrand(branding), menu, offers: toOfferRules(offers.docs, menu) }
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
