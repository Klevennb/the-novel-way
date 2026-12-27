# Activate sharing per browser and recover each book with its own key

Accepted December 27, 2026 for beta reading ticket 03.

[ADR 0044](0044-free-tier-pilot.md) found the $0 pilot feasible under
conditions, so hosted work can start. This ticket adds the first part: an
invited author activates sharing in one browser, enables sharing for books,
and regains control of a specific book from another browser. Rounds
themselves arrive in ticket 04. Writing, personal reading, PDF export,
backups and transfers are unchanged, and need no activation, prompt or
network connection.

## The service

`service/` is a Cloudflare Worker with a D1 database, kept outside `src/` as
the pilot was. Its request and response shapes live in one dependency-free
module, `src/features/beta-reading/sharing-contract.ts`. The service
validates requests against it, and the app validates responses against it.
Version 1 has six routes:

| Route                            | Who may call it               | What it does                                           |
| -------------------------------- | ----------------------------- | ------------------------------------------------------ |
| `POST /v1/activations`           | Anyone holding a code         | Redeems a one-time code for this installation          |
| `GET /v1/installation`           | An installation               | Confirms the installation is activated                 |
| `POST /v1/books`                 | An activated installation     | Enables sharing for a book and grants it to the caller |
| `GET /v1/books/:id`              | A grant for that book         | Returns the book and its rounds                        |
| `POST /v1/books/:id/grants`      | Anyone holding the book's key | Exchanges the recovery key for a new grant             |
| `PUT /v1/books/:id/recovery-key` | A grant for that book         | Replaces the recovery key                              |

Credentials travel only in `Authorization: Bearer`, or in request bodies,
never in URLs. The service stores every secret only as a SHA-256 hash: codes,
installation credentials, recovery keys and grants. Each secret is 32 random
bytes (codes carry 100 bits), so a hash cannot be reversed or guessed.

Every response is `private, no-store`. Cross-origin calls are answered only
for the origins in `APP_ORIGINS`. Observability and logs are off, and the
service never logs a request or an error cause.

## Codes are issued from the command line

`npm run sharing:codes -- --local|--remote [--count n] [--label text]`
generates codes on the operator's machine and prints each one once. It then
inserts only their hashes, through `wrangler d1 execute`. There is no admin
route, so no credential exists that could issue codes over the network.
`wrangler d1 execute` takes no bound parameters, so the command builds the
SQL only from hex hashes, an ISO time and a label restricted to safe
characters.

Codes are 20 Crockford base32 characters, shown as four groups of five. The
app forgives case, spaces, dashes and the look-alikes I, L and O.

## Redemption has one winner

Claiming the code and recording the installation happen in one D1 batch, and
only an unredeemed code can be claimed. Twenty concurrent redemptions of one
code produce exactly one success; the rest are told the code was used. The
service answers an unknown code ("isn't recognized") differently from a
spent one ("already been used"). Neither answer repeats the code.

## A key buys a grant

Each browser holds its own **grant** for each shared book, in the sharing
database. The **book recovery key** is a separate secret. The author
downloads it once as a `.novelway-key` file, and the browser never stores it.
Enabling a book creates both. Recovering a book in another browser exchanges
the key for a new grant there. This was chosen over storing the key itself as
the credential, because a copied or leaked browser database then exposes only
that browser's grant, never the key that controls the book from anywhere.

- A key restores only its own book. The service checks the book's portable
  identity as well as the key, so a right key cannot attach its rounds to a
  different book. An unknown book and a wrong key get the same answer.
- A key grants no activation. A browser that recovered a book still needs its
  own code to enable new ones.
- Replacing a key retires every earlier key file. Existing grants keep
  working.
- Importing a book, or knowing its title, local entry or portable identity,
  grants nothing. Bindings belong to a library entry together with its
  portable identity, so independent copies of a book never share access.

The key file is readable JSON: format, version, service address, the book's
service identity and portable identity, its title (for recognition only), the
creation time and the key. The app refuses a key from another service, from a
newer app, or one that is damaged, before sending anything.

## Interrupted requests finish rather than repeat

The browser creates every secret and saves its pending state before sending:
the installation credential, the book's service ID, the grant and the
recovery key. Repeating a request after a lost answer therefore finds the same
records. The service treats an identical repeat as success. The next view of
the page asks the service whether a pending request took effect, then keeps
or discards its state. A code redeemed just before the connection broke is
not lost, and a code whose redemption never left stays usable.

If the answer to enabling a book is lost, the page that sent it still offers
the key. After a reload, the key can no longer be downloaded, so the page
offers to create a new one.

## Credentials stay apart from books

Sharing credentials live in their own IndexedDB database,
`the-novel-way-sharing`, never in the writing database. Full backups, book
transfers, restore points and the read-only storage diagnostic all read only
the writing database, so none of them can carry a credential. Keeping them
apart also avoids a writing-database version change, and the update checks
that version change would trigger.

Optionally putting an encrypted recovery key in a backup is
[ticket 24](../../.scratch/beta-reading/issues/24-protect-a-recovery-key-in-a-backup.md).

## The app is unchanged without a service

The sharing panel exists only in builds that set `VITE_SHARING_SERVICE_URL`.
Without it, the beta reading page keeps its local-only note and nothing can
contact a service. With it, a browser that has never used sharing sends
nothing until the author activates or recovers. Before either, the panel
states that the service's administrators could technically read what is
shared, and asks the author to confirm they understand.

## Testing

- `npm run test:service` runs the service under Miniflare, with codes issued
  by the real command. It covers concurrent redemption, lost and unsent
  answers, wrong keys and wrong books, key replacement, origins and hashed
  storage. It also drives the app's own `SharingAccess` against the service.
- The browser journeys run a local service and a second dev server built with
  its address, in Chromium and Firefox. They cover the following:
  - activation and enabling a book, with the key download;
  - recovery in a fresh browser;
  - a key used on another book;
  - invalid and spent codes;
  - a lost answer finished by reload;
  - credentials absent from the writing database, full backups and
    transfers;
  - no requests or prompts without activation.
- Every other browser journey uses the app without a service.

## Consequences

- Ticket 04 adds rounds to the `rounds` table and the routes that publish
  them, authorized by a book grant.
- The service has no budgets yet. Ticket 27 adds the self-enforced limits
  that ADR 0044 requires before any deployment that readers use.
- Deploying needs a D1 database ID in `service/wrangler.jsonc`, the app's
  origin in `APP_ORIGINS`, and the app built with the service address.
- Clearing site data discards the browser's activation and grants, and
  permanently removing a library entry leaves its grant unused. The recovery
  key restores control of the book; a new activation needs a new code.
- No grant can be revoked yet. Replacing a key stops new recoveries with an
  old key, but grants already given keep working.
