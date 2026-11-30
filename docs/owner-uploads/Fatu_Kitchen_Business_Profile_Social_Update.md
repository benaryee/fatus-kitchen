# Fatu’s Kitchen — Business Profile & Social Channel Update

**Status:** Approved source-of-truth update while domain, hosting, and remaining account details are collected  
**Business:** Fatu’s Kitchen LLC  
**Owner/Chef:** Fatu Rimbert

## 1. Public business information

Use these details consistently on the website, transactional emails, packing slips, customer-service templates, and social profiles.

| Field | Approved public value |
|---|---|
| Legal business name | Fatu’s Kitchen LLC |
| Brand/display name | Fatu’s Kitchen |
| Business phone | +1 (346) 625-7988 |
| Business email | fatuskitchen1@gmail.com |
| Business address | 3746 Havenmoor Pl., Katy, TX 77449 |
| Owner/Chef | Chef Fatu Rimbert |
| Service note | Frozen meals shipped to eligible addresses in the contiguous United States |
| Pickup note | No customer pickup or public pickup location |

### Address display rule

When the street address is shown publicly, label it **“Business/Mailing Address — No Customer Pickup.”** Do not describe it as a restaurant, storefront, pickup point, or walk-in location.

## 2. Private information rule

Chef Fatu’s personal mobile number is **private** and must not be included in:

- website source code, public environment variables, page metadata, structured data, or analytics;
- customer receipts, order emails, packing slips, shipping labels, or support templates;
- social profiles, posts, advertisements, or link-in-bio pages;
- screenshots, developer documentation intended for broad access, or public issue trackers.

If the personal number is needed for internal operational escalation, store it only in an owner-controlled password manager or secrets system with restricted staff access. The public contact number is **+1 (346) 625-7988**.

## 3. Confirmed social channels

| Channel | Public identity | Confirmed link | Required action |
|---|---|---|---|
| Facebook | **Fatu’s Kitchen** (`fatus.kitchen973`) | `https://www.facebook.com/fatus.kitchen973/` | Use as the website/social icon destination; add the ordering URL when the domain is live. |
| Instagram | **@fatus.kitchen** | `https://www.instagram.com/fatus.kitchen/` | Use as the website/social icon destination; add the ordering URL when the domain is live. |
| TikTok | **@fatus.kitchen** | `https://www.tiktok.com/@fatus.kitchen` | Use as the website/social icon destination; add the ordering URL when the domain is live. |

The owner has confirmed the official Facebook, Instagram, and TikTok profile links. No YouTube, X, LinkedIn, Pinterest, or WhatsApp business account is confirmed at this time; do not publish icons for unconfirmed channels.

## 4. Standard social profile content

### Display name

**Fatu’s Kitchen | Authentic Liberian Cuisine**

### Short bio

**Authentic Liberian meals made with love by Chef Fatu. Frozen and securely shipped across the eligible contiguous U.S. $160 minimum order. No pickup.**

### Contact fields

- Phone: **+1 (346) 625-7988**
- Email: **fatuskitchen1@gmail.com**
- Address label: **Business/Mailing Address — No Customer Pickup**
- Website/order link: **Pending final domain**

### Launch-day pinned post/update

Publish a coordinated launch message on Instagram, TikTok, and Facebook containing:

- the new owner-controlled ordering website;
- the strict **$160 minimum**, calculated using the qualifying order total defined by the platform;
- frozen-meal shipping to eligible contiguous-U.S. addresses only;
- no pickup or walk-in service;
- standard 48-hour preparation lead time and minimum four-day catering lead time;
- the business phone and email for support.

## 5. Website and system placements

Apply this profile to the following components:

1. **Global header:** business phone, email, and confirmed social icons.
2. **Global footer:** legal name, public contact information, social links, and the “No Customer Pickup” notice.
3. **Contact page:** business contact card and customer-service form; do not expose Chef Fatu’s personal mobile number.
4. **Checkout/help copy:** business phone and email only.
5. **Order confirmations and status emails:** brand name, public support contact, and confirmed social links.
6. **Packing slips:** legal business name and public business contact details.
7. **Structured data:** use `Organization` or an appropriate non-storefront business representation; do not advertise public opening hours or pickup availability.
8. **Social sharing metadata:** use “Fatu’s Kitchen” consistently in titles and preview cards.

## 6. Implementation configuration

```ts
export const businessProfile = {
  legalName: "Fatu’s Kitchen LLC",
  brandName: "Fatu’s Kitchen",
  ownerDisplayName: "Chef Fatu Rimbert",
  publicPhoneE164: "+13466257988",
  publicPhoneDisplay: "+1 (346) 625-7988",
  publicEmail: "fatuskitchen1@gmail.com",
  businessAddress: {
    line1: "3746 Havenmoor Pl.",
    city: "Katy",
    region: "TX",
    postalCode: "77449",
    country: "US",
    publicLabel: "Business/Mailing Address — No Customer Pickup",
  },
  fulfillment: {
    customerPickupEnabled: false,
    shipsFrozenMeals: true,
  },
  social: {
    facebook: {
      displayName: "Fatu’s Kitchen",
      handle: "fatus.kitchen973",
      url: "https://www.facebook.com/fatus.kitchen973/",
    },
    instagram: {
      handle: "@fatus.kitchen",
      url: "https://www.instagram.com/fatus.kitchen/",
    },
    tiktok: {
      handle: "@fatus.kitchen",
      url: "https://www.tiktok.com/@fatus.kitchen",
    },
  },
} as const;
```

The private owner mobile number must never be added to this public configuration object.

## 7. Remaining items to collect

- Final production domain and preferred canonical URL (`www` or apex domain).
- Owner confirmation on whether the street address should appear on every social profile or only on the website Contact/Legal pages.
- Final business hours for phone/customer-service availability, if they will be published.
- Final logo/profile image and channel-specific cover images.
- Final link-in-bio destination, tracking parameters, and social account administrator access.
- Verified Zelle and Cash App business handles; keep unpublished until the manual-payment workflow is approved and tested.

## 8. Release acceptance checks

- Search the production build and content system for Chef Fatu’s private mobile number; the result must be zero occurrences.
- Confirm that every phone link uses `tel:+13466257988` and every email link uses `mailto:fatuskitchen1@gmail.com`.
- Confirm Facebook, Instagram, and TikTok links open the intended profiles.
- Confirm every public address placement includes “No Customer Pickup.”
- Confirm no unapproved social channel icon appears.
- Confirm the website and all social profiles use the same spelling, punctuation, phone number, and email address.
