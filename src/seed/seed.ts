/* One-time import of the current static website into the admin database.
   Run:  npm run seed   (refuses to run twice unless SEED_RESET=1, which wipes content first)
   Source folder: OLD_SITE env var, default C:/Users/user/Downloads/Anita's Beauty Salon
   All text below is copied from the live static pages as of 1 Dec 2026, so day one looks the same. */
import config from '@payload-config'
import fs from 'fs'
import path from 'path'
import { getPayload } from 'payload'
import vm from 'vm'
import { slugify } from '../lib/slug'

const OLD = process.env.OLD_SITE || "C:/Users/user/Downloads/Anita's Beauty Salon"
const ctx = { skipRevalidate: true }

async function main() {
  const payload = await getPayload({ config })

  const existing = await payload.count({ collection: 'categories' })
  if (existing.totalDocs && process.env.SEED_RESET !== '1') {
    throw new Error('The database already has content. Set SEED_RESET=1 to wipe it and import again.')
  }
  if (process.env.SEED_RESET === '1') {
    for (const collection of ['pages', 'offers', 'services', 'categories', 'media'] as const) {
      await payload.delete({ collection, where: { id: { exists: true } }, context: ctx, overrideAccess: true })
    }
  }

  /* ---------- Old data.js ---------- */
  const sandbox: any = { window: {} }
  vm.runInNewContext(fs.readFileSync(path.join(OLD, 'assets/data.js'), 'utf8'), sandbox)
  const S = sandbox.window.SALON
  if (!S?.menu?.length) throw new Error('Could not read the menu from data.js')

  /* ---------- Photos ---------- */
  const alts: Record<string, string> = {
    'hero.jpg': 'A beautician giving a relaxing head massage during a facial',
    'bridal.jpg': 'Close-up of bridal eye makeup being applied',
    'studio.jpg': 'Salon chairs and mirrors in a bright beauty studio',
    'home-visit.jpg': 'A therapist pouring massage oil during a relaxing treatment',
    'gallery-1.jpg': 'Styling stations with round mirrors',
    'gallery-2.jpg': 'A client having her hair washed',
    'gallery-3.jpg': 'Freshly painted nails in soft lilac and white',
    'gallery-4.jpg': 'Face oil bottle on a wooden tray with eucalyptus',
    'gallery-5.jpg': 'A long salon floor with styling chairs',
    'gallery-6.jpg': 'A drop of serum falling from a dropper',
    'pkg-party.jpg': 'Party makeup',
    'pkg-engagement.jpg': 'Engagement makeup',
    'pkg-bridal.jpg': 'Bridal makeup',
    'pkg-hair.jpg': 'Hair styling',
    'pkg-saree.jpg': 'Saree draping',
  }
  const media: Record<string, number | string> = {}
  const imgDir = path.join(OLD, 'assets/img')
  for (const file of fs.readdirSync(imgDir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort()) {
    const doc = await payload.create({
      collection: 'media',
      data: { alt: alts[file] ?? '' },
      filePath: path.join(imgDir, file),
      context: ctx,
      overrideAccess: true,
    })
    media[file] = doc.id
  }
  const img = (p: string) => {
    const id = media[path.basename(p)]
    if (id == null) throw new Error(`Missing photo ${p}`)
    return id
  }
  payload.logger.info(`Imported ${Object.keys(media).length} photos`)

  /* ---------- Categories and services ---------- */
  const line: Record<string, { service: number | string; col: '1' | '2' }> = {}
  let serviceCount = 0
  for (const c of S.menu) {
    const cols: string[] = c.cols ?? []
    const cat = await payload.create({
      collection: 'categories',
      data: {
        name: c.cat,
        code: c.key,
        blurb: c.blurb,
        image: img(c.image),
        columns: cols.map((label) => ({ label, code: slugify(label) })),
        nameFormat: c.label ?? '{item} {col}',
      } as any,
      context: ctx,
      overrideAccess: true,
    })
    for (const row of c.items) {
      const last = row[row.length - 1]
      const opts = last && typeof last === 'object' ? last : {}
      const code = `${c.key}-${slugify(row[0])}`
      const lineIds = cols.length ? cols.map((col) => `${code}-${slugify(col)}`) : [code]
      const rowImage = opts.image ?? lineIds.map((id) => S.serviceImages?.[id]).find(Boolean)
      const svc = await payload.create({
        collection: 'services',
        data: {
          name: row[0],
          category: cat.id,
          code,
          price: typeof row[1] === 'number' ? row[1] : null,
          price2: cols.length > 1 && typeof row[2] === 'number' ? row[2] : null,
          startingPrice: Boolean(opts.from),
          image: rowImage ? img(rowImage) : null,
        } as any,
        context: ctx,
        overrideAccess: true,
      })
      lineIds.forEach((id, i) => {
        if (typeof row[1 + i] === 'number') line[id] = { service: svc.id, col: i === 0 ? '1' : '2' }
      })
      serviceCount++
    }
  }
  const pick = (id: string) => {
    if (!line[id]) throw new Error(`Unknown service ${id}`)
    return line[id]
  }
  payload.logger.info(`Imported ${S.menu.length} categories, ${serviceCount} service rows, ${Object.keys(line).length} bookable prices`)

  /* ---------- Studio details ---------- */
  await payload.updateGlobal({
    slug: 'settings',
    data: {
      studioName: S.name,
      whatsapp: S.whatsapp,
      phoneDisplay: S.phoneDisplay,
      address: S.address,
      mapsLink: 'https://maps.google.com/?q=Anita%27s+Beauty+Studio,+Sector+49,+Noida,+Uttar+Pradesh+201304',
      hours: S.hours,
      replyPromise: 'We reply within 30 minutes during opening hours',
      homeVisitFee: S.homeVisitFee,
      homeVisitFreeAbove: S.homeVisitFreeAbove,
      homeVisitHours: '8 AM – 8 PM',
      homeVisitArea: 'within 8 km of the studio',
      slots: ['09:00', '10:30', '12:00', '13:30', '15:00', '16:30', '18:00'].map((time) => ({ time })),
      noticeHours: 2,
      bookingDays: 7,
      nav: [
        { label: 'Home', link: '/' },
        { label: 'Services', link: '/services' },
        { label: 'Packages', link: '/packages' },
        { label: 'Build your own', link: '/build' },
        { label: 'Contact', link: '/contact' },
      ],
      bookButton: { label: 'Book now', link: '/services' },
      footerBlurb:
        'A women-led beauty studio offering facials, waxing, threading, nail care, body care and makeup, in-studio and at home.',
      footerLinks: [
        { label: 'Services & prices', link: '/services' },
        { label: 'Makeup packages', link: '/packages' },
        { label: 'Build your own booking', link: '/build' },
        { label: 'Cart', link: '/cart' },
      ],
      footerHours: [{ text: 'Studio · 9 AM – 8 PM' }, { text: 'Home visits · 8 AM – 8 PM' }, { text: 'All days' }],
      socialLinks: [{ label: 'Instagram' }, { label: 'Facebook' }, { label: 'Google Maps' }],
      defaultDescription:
        'Beauty studio in Sector 49, Noida: facials, waxing, threading, nail care, body care and makeup, at our studio or at your home.',
    } as any,
    context: ctx,
    overrideAccess: true,
  })

  /* ---------- Pages ---------- */
  const btn = (label: string, link: string, style: 'primary' | 'ghost' = 'primary') => ({ label, link, style })
  const makeup = ['makeup-party-makeup', 'makeup-engagement-makeup', 'makeup-bridal-makeup', 'makeup-hair-style', 'makeup-saree-draping']

  const pages: any[] = [
    {
      slug: 'home',
      title: "Anita's Beauty Studio",
      description:
        "Anita's Beauty Studio, Sector 49 Noida: clean-ups and facials, waxing, threading, bleach and de-tan, manicure, pedicure, body care, and party, engagement and bridal makeup by certified women beauticians, at our studio or at your home.",
      layout: [
        {
          blockType: 'hero',
          eyebrow: 'Women-led beauty studio · In-studio & home visits',
          heading: 'Unhurried beauty, *at our studio* or in your living room.',
          lede: "Anita's team of certified women beauticians brings the same care, products and hygiene to every appointment, whether you visit us or we visit you. Gentle on your skin, honest with your time.",
          chips: [
            { icon: 'shield', text: 'Background-checked team' },
            { icon: 'check', text: 'Sealed single-use kits' },
            { icon: 'clock', text: 'Slots 8 AM – 8 PM' },
          ],
          buttons: [btn('See prices', '/services'), btn('Makeup packages', '/packages', 'ghost')],
          facts: [
            { value: '12+', label: 'years of practice' },
            { value: '{services}', label: 'treatments on our menu' },
            { value: '100%', label: 'women-led team' },
          ],
          image: img('hero.jpg'),
          priceCard: { title: 'From our menu', items: [pick('facial-lotus-hydra-facial'), pick('wax-full-arms-rica')] },
        },
        {
          blockType: 'offerBand',
          source: 'manual',
          title: 'First visit offer:',
          text: 'free Eyebrow Threading with any package.',
          smallPrint: 'Mention "FIRSTGLOW" in your booking notes. Valid for new clients.',
          button: { label: 'See packages', link: '/packages' },
        },
        {
          blockType: 'promise',
          items: [
            { title: 'Certified beauticians', text: 'Trained in-house and background checked.' },
            { title: 'Single-use kits', text: 'Fresh spatulas, strips and towels, opened in front of you.' },
            { title: 'Studio or home', text: 'Home visits 8 AM – 8 PM; free travel above {freeAbove}.' },
            { title: 'Trusted brands', text: 'Lotus, O+3, VLCC, Casmara, Kanpeki and Rica.' },
          ],
        },
        {
          blockType: 'categoryGrid',
          eyebrow: 'Our treatments',
          heading: 'What would you like today?',
          lede: '{categories} treatment families and {services} services, all at clear menu prices. Tap a category to see every option.',
          button: { label: 'Full price list', link: '/services' },
        },
        {
          blockType: 'quickPicks',
          eyebrow: 'Quick picks',
          heading: 'Everyday treatments',
          showTabs: true,
          items: S.quickPicks.map(pick),
        },
        {
          blockType: 'packageCards',
          eyebrow: 'Makeup packages',
          heading: 'Makeup for every occasion',
          lede: 'Party, engagement and bridal makeup, plus hair styling and saree draping. Prices shown are starting prices.',
          button: { label: 'See all packages', link: '/packages' },
          tinted: true,
          items: makeup.slice(0, 3).map(pick),
          customCard: { show: false },
        },
        {
          blockType: 'features',
          eyebrow: "Why Anita's",
          heading: 'Small salon habits that make a big difference',
          lede: "We've kept the things clients tell us they value most, and made them the rule for every appointment.",
          items: [
            { icon: 'person', title: 'Women-only team', text: 'Every beautician is a trained woman professional, background checked before her first appointment.' },
            { icon: 'kit', title: 'Sealed, single-use kits', text: 'Spatulas, strips, sheets and towels are opened in front of you and thrown away after your session.' },
            { icon: 'bottle', title: 'Trusted product brands', text: 'Professional ranges from Lotus, O+3, VLCC, Casmara, Kanpeki, Sara and Rica.' },
            { icon: 'sparkle', title: 'Makeup for every occasion', text: 'Party, engagement and bridal makeup, plus hair styling and saree draping.' },
            { icon: 'home', title: 'Studio or home, same care', text: 'Visit our calm studio or book a home visit. Same team, same products, same price list.' },
            { icon: 'list', title: 'Clear prices, no upselling', text: 'What you see on the menu is what you pay. Your beautician will never push extra add-ons.' },
          ],
        },
        {
          blockType: 'splitBand',
          dark: true,
          image: img('bridal.jpg'),
          eyebrow: 'Bridal care',
          heading: "Getting married? We'll plan your glow with you.",
          lede: 'Bridal and engagement makeup, hair styling and saree draping, plus pre-wedding facials, waxing, bleach and nail care from our menu, all in one booking.',
          points: [
            { text: 'Bridal makeup from {price:makeup-bridal-makeup}' },
            { text: 'Engagement makeup from {price:makeup-engagement-makeup}' },
            { text: 'Hair styling from {price:makeup-hair-style}, saree draping {price:makeup-saree-draping}' },
            { text: 'Facials, waxing, bleach and nail care at menu prices' },
          ],
          buttons: [btn('See bridal makeup', '/packages#makeup-bridal-makeup'), btn('Build your booking', '/build', 'ghost')],
        },
        {
          blockType: 'visitCards',
          eyebrow: 'Two ways to visit',
          heading: 'Come to us, or we come to you',
          cards: [
            {
              image: img('studio.jpg'),
              title: 'At the studio',
              text: 'A calm, private space with reclining chairs, steam and soft light. Ideal for longer facials and bridal sittings.',
              points: [
                { text: 'Walk-ins welcome when a chair is free' },
                { text: 'Tea or herbal water while you wait' },
                { text: 'Parking available nearby' },
              ],
            },
            {
              image: img('home-visit.jpg'),
              title: 'At your home',
              text: 'Your beautician arrives with a foldable table, a fresh sheet and a sealed kit. We leave your room as we found it.',
              points: [
                { text: 'Slots from 8 AM to 8 PM, all days' },
                { text: 'Free travel on bookings above {freeAbove}' },
                { text: 'Pay by UPI, card or cash' },
              ],
            },
          ],
        },
        {
          blockType: 'steps',
          eyebrow: 'How booking works',
          heading: 'Four steps, about two minutes',
          steps: [
            { title: 'Pick your services', text: 'Add services from our menu, or choose a makeup package.' },
            { title: 'Choose a slot', text: 'Studio or home, any time from 8 AM to 8 PM.' },
            { title: 'Confirm on WhatsApp', text: 'We confirm your slot and send a payment link if you chose to pay online.' },
            { title: 'Relax', text: 'Your beautician arrives, or welcomes you at the studio.' },
          ],
        },
        {
          blockType: 'gallery',
          eyebrow: "Inside Anita's",
          heading: 'A look around',
          button: { label: 'Visit the studio', link: '/contact' },
          images: [
            { image: img('gallery-1.jpg'), shape: 'wide' },
            { image: img('gallery-2.jpg'), shape: 'tall' },
            { image: img('gallery-3.jpg'), shape: 'normal' },
            { image: img('gallery-4.jpg'), shape: 'normal' },
            { image: img('gallery-6.jpg'), shape: 'normal' },
            { image: img('gallery-5.jpg'), shape: 'wide' },
          ],
        },
        {
          blockType: 'faq',
          eyebrow: 'Good to know',
          heading: 'Questions, answered',
          lede: "Can't find your answer? [Message us](/contact) and a real person replies.",
          openFirst: true,
          items: [
            {
              question: 'How do I book an appointment?',
              answer:
                'Add services or a makeup package to your cart, choose studio or home, pick a date and time, and send the booking to us on WhatsApp. We confirm within 30 minutes during opening hours.',
            },
            {
              question: 'Which treatments can I book at home?',
              answer:
                'Most of our menu, from facials and waxing to threading, bleach, manicure and pedicure. Choose "At my home" at checkout and we\'ll confirm on WhatsApp.',
            },
            {
              question: 'Are your beauticians trained and verified?',
              answer: 'Yes. Every beautician is trained in-house and background checked before she starts seeing clients.',
            },
            {
              question: 'Which products do you use?',
              answer:
                "Professional ranges from Lotus, O+3, VLCC, Casmara, Kanpeki, Sara and Rica. Tell us about allergies when you book and we'll plan around them.",
            },
            {
              question: 'Are there any hidden charges?',
              answer:
                'No. You pay the menu price shown at checkout. Makeup and hair styling show starting prices, and we confirm your final price on WhatsApp before your appointment. Home visits below {freeAbove} carry a {fee} travel fee, shown before you book.',
            },
            {
              question: 'How do I pay?',
              answer: 'Pay online with the secure link we send on WhatsApp, or pay by UPI, card or cash after your service.',
            },
          ],
        },
        {
          blockType: 'ctaCards',
          cards: [
            {
              dark: true,
              eyebrow: 'Ready when you are',
              heading: 'Book your next appointment',
              text: 'Pick services from our menu or choose a makeup package. Slots open from 8 AM to 8 PM, all week.',
              buttonLabel: 'Start booking',
              buttonLink: '/packages',
            },
            {
              dark: false,
              eyebrow: 'Gift a glow',
              heading: 'Treat someone you love',
              text: "Add any service or makeup package to your cart and write the recipient's name in the booking notes. We'll send a gift message on WhatsApp.",
              buttonLabel: 'Choose a gift package',
              buttonLink: '/packages',
            },
          ],
        },
      ],
    },
    {
      slug: 'services',
      title: 'Services & Prices',
      description:
        "Full price list at Anita's Beauty Studio, Sector 49 Noida: clean-ups and facials, bleach and de-tan, body care, manicure and pedicure, threading, waxing, head massage and makeup.",
      layout: [
        {
          blockType: 'pageHero',
          crumb: 'Services',
          heading: 'Treatments & prices',
          lede: "Our full studio menu. Add what you'd like to your cart, pick a slot, and send the booking to us on WhatsApp.",
        },
        {
          blockType: 'priceList',
          note: 'Prices marked "from" are starting prices; we confirm your final price on WhatsApp. Home visits below {freeAbove} carry a {fee} travel fee.',
        },
      ],
    },
    {
      slug: 'packages',
      title: 'Makeup Packages',
      description:
        "Makeup packages at Anita's Beauty Studio, Sector 49 Noida: party makeup from ₹2,499, engagement makeup from ₹6,999, bridal makeup from ₹14,999, hair styling from ₹299 and saree draping ₹499.",
      layout: [
        {
          blockType: 'pageHero',
          crumb: 'Packages',
          heading: 'Makeup packages',
          lede: 'Party, engagement and bridal makeup, plus hair styling and saree draping. Add a package to your cart, and add any other services from our menu to the same booking.',
        },
        {
          blockType: 'packageCards',
          tinted: false,
          items: makeup.map(pick),
          customCard: {
            show: true,
            label: 'Everything else',
            title: 'Pick from the full menu',
            text: 'Facials, waxing, threading, nail care, body care and more, at menu prices.',
            buttonLabel: 'Build your own booking',
            buttonLink: '/build',
          },
        },
        {
          blockType: 'faq',
          eyebrow: 'About packages',
          heading: 'Good to know',
          openFirst: true,
          items: [
            {
              question: 'What does "starting" price mean?',
              answer:
                "It's the lowest price for that package. Tell us the look you'd like in your booking notes and we'll confirm your final price on WhatsApp before your appointment.",
            },
            {
              question: 'Can I add other services?',
              answer:
                'Yes. Add facials, waxing, threading, nail care or anything else from our [menu](/services) to the same booking. Every service is charged at its menu price.',
            },
            {
              question: 'Can I book a package as a gift?',
              answer: "Yes. Add it to your cart and write the recipient's name in the notes at checkout. We'll share a gift message on WhatsApp.",
            },
          ],
        },
      ],
    },
    {
      slug: 'build',
      title: 'Build Your Booking',
      description: "Pick any services from the Anita's Beauty Studio menu and book them together, at menu prices.",
      layout: [
        {
          blockType: 'pageHero',
          crumb: 'Build your own',
          heading: 'Build your own booking',
          lede: "Search or browse the full menu and tap + on everything you'd like. It all goes into one booking, at menu prices.",
        },
        { blockType: 'builder', summaryTitle: 'Your booking', searchPlaceholder: 'Search services, e.g. pedicure' },
      ],
    },
    {
      slug: 'cart',
      title: 'Cart',
      description: '',
      layout: [
        {
          blockType: 'checkout',
          heading: 'Your cart',
          emptyHeading: 'Your cart is empty',
          emptyText: 'Add services from our menu, or choose a makeup package.',
          confirmText: 'Send this booking to us on WhatsApp to lock in your slot.',
        },
      ],
    },
    {
      slug: 'contact',
      title: 'Contact',
      description:
        "Visit or call Anita's Beauty Studio. Studio address, opening hours, home visit areas and answers to common questions.",
      layout: [
        {
          blockType: 'pageHero',
          crumb: 'Contact',
          heading: 'Visit, call or message',
          lede: 'A real person answers on WhatsApp during opening hours, usually within 30 minutes.',
        },
        {
          blockType: 'contact',
          detailsTitle: 'The studio',
          formTitle: 'Send us a message',
          formHint: 'Ask about a treatment, a makeup look or a home visit',
        },
        {
          blockType: 'faq',
          eyebrow: 'Good to know',
          heading: 'Questions, answered',
          openFirst: true,
          items: [
            {
              question: 'Which products do you use?',
              answer: 'Professional ranges from Lotus, O+3, VLCC, Casmara, Kanpeki, Sara and Rica. Tell us about any allergies when you book.',
            },
            {
              question: 'Which areas do you cover for home visits?',
              answer: "Anywhere within 8 km of the studio. Further away? Message us and we'll check availability.",
            },
            { question: 'Is there a minimum booking amount?', answer: 'No minimum. Home visits below {freeAbove} carry a {fee} travel fee.' },
            {
              question: 'Are all your beauticians women?',
              answer: 'Yes. Every member of our team is a trained woman beautician, at the studio and on home visits.',
            },
            {
              question: 'How do I pay?',
              answer: 'Pay online with the secure link we send on WhatsApp, or pay by UPI, card or cash after your service.',
            },
          ],
        },
      ],
    },
  ]

  for (const p of pages) {
    await payload.create({ collection: 'pages', data: { ...p, _status: 'published' }, context: ctx, overrideAccess: true })
  }
  payload.logger.info(`Imported ${pages.length} pages`)
}

// `payload run` exits as soon as this module finishes loading, so wait for the import here.
try {
  await main()
  process.exit(0)
} catch (err) {
  console.error(err)
  process.exit(1)
}
