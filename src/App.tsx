import { MessageScroller } from "@shadcn/react/message-scroller"
import * as React from "react"

type Msg = { id: string; role: "user" | "assistant"; text: string }

const lines = (prefix: string, n: number) =>
  Array.from({ length: n }, (_, i) => `${prefix} line ${i + 1}`).join("\n")

const seed: Msg[] = [
  { id: "s1", role: "user", text: "Earlier question one?" },
  { id: "s2", role: "assistant", text: lines("Earlier answer one,", 14) },
  { id: "s3", role: "user", text: "Earlier question two?" },
  { id: "s4", role: "assistant", text: lines("Earlier answer two,", 14) },
  { id: "s5", role: "user", text: "Earlier question three?" },
  { id: "s6", role: "assistant", text: "Short final earlier answer." },
]

const t0 = performance.now()

function log(msg: string, cls = "") {
  const el = document.getElementById("log")
  if (!el) return
  const line = document.createElement("div")
  if (cls) line.className = cls
  line.textContent = `[${((performance.now() - t0) / 1000).toFixed(3)}] ${msg}`
  el.appendChild(line)
  el.scrollTop = el.scrollHeight
  // eslint-disable-next-line no-console
  console.log(line.textContent)
}

/** Instruments the viewport (programmatic scrolls), the tail spacer (height
 * changes), and the last anchored row (viewport-relative position changes).
 * Pure DOM — no React state, so logging never mutates the observed layout. */
function useInstrumentation(scrollerKey: number) {
  React.useEffect(() => {
    const vp = document.querySelector<HTMLElement>(".viewport")
    if (!vp) return

    const desc = Object.getOwnPropertyDescriptor(
      Element.prototype,
      "scrollTop",
    )!
    Object.defineProperty(vp, "scrollTop", {
      configurable: true,
      get() {
        return desc.get!.call(this)
      },
      set(v: number) {
        log(
          `viewport scrollTop -> ${Math.round(v)} (was ${Math.round(desc.get!.call(this))})`,
          "scroll",
        )
        desc.set!.call(this, v)
      },
    })
    const origScrollTo = vp.scrollTo.bind(vp)
    vp.scrollTo = ((...args: unknown[]) => {
      const top =
        typeof args[0] === "object" && args[0] !== null
          ? ((args[0] as ScrollToOptions).top ?? 0)
          : ((args[1] as number) ?? 0)
      log(
        `viewport scrollTo -> ${Math.round(top)} (was ${Math.round(desc.get!.call(vp))})`,
        "scroll",
      )
      return origScrollTo(...(args as [ScrollToOptions]))
    }) as typeof vp.scrollTo

    let lastSpacer = -1
    let lastSpacerHidden: boolean | null = null
    let lastAnchorTop: number | null = null
    let lastAnchorId: string | null = null
    let raf = 0
    const sample = () => {
      const spacer = document.querySelector<HTMLElement>(".spacer")
      if (spacer) {
        const h = Math.round(spacer.getBoundingClientRect().height)
        const hidden = spacer.offsetParent === null && h === 0
        if (h !== lastSpacer || hidden !== lastSpacerHidden) {
          log(`spacer: height=${h}px hidden=${hidden}`)
          lastSpacer = h
          lastSpacerHidden = hidden
        }
      }
      const anchors = document.querySelectorAll<HTMLElement>(
        '[data-scroll-anchor="true"]',
      )
      const anchor = anchors[anchors.length - 1]
      if (anchor) {
        const id = anchor.getAttribute("data-message-id")
        const top = Math.round(
          anchor.getBoundingClientRect().top - vp.getBoundingClientRect().top,
        )
        if (id !== lastAnchorId) {
          log(`anchored row is now "${id}" (viewport-relative top ${top})`)
          lastAnchorId = id
          lastAnchorTop = top
        } else if (lastAnchorTop !== null && Math.abs(top - lastAnchorTop) > 1) {
          log(
            `ANCHORED ROW MOVED: viewport-relative top ${lastAnchorTop} -> ${top}`,
            "moved",
          )
          lastAnchorTop = top
        }
      }
      raf = requestAnimationFrame(sample)
    }
    raf = requestAnimationFrame(sample)

    return () => {
      cancelAnimationFrame(raf)
      delete (vp as { scrollTop?: unknown }).scrollTop
      vp.scrollTo = origScrollTo
    }
  }, [scrollerKey])
}

export function App() {
  const [messages, setMessages] = React.useState<Msg[]>(seed)
  const [working, setWorking] = React.useState<{
    badge: boolean
    status: boolean
  } | null>(null)
  const [scrollerKey, setScrollerKey] = React.useState(1)
  // Toggle for the registry item classes ([content-visibility:auto] +
  // [contain-intrinsic-size:auto_10rem]). Turning them off fixes Bug 1 and
  // Bug 3 (both are placeholder measurement); Bug 2 still reproduces (it is
  // a design gap in the handoff trigger, independent of measurement).
  const [registryItemStyling, setRegistryItemStyling] = React.useState(true)
  const itemClass = registryItemStyling ? "item" : "item-nocv"
  const timers = React.useRef<number[]>([])

  useInstrumentation(scrollerKey)

  const clearTimers = () => {
    for (const t of timers.current) window.clearTimeout(t)
    timers.current = []
  }

  const reset = () => {
    clearTimers()
    log("=== RESET (remount scroller with seed transcript) ===", "marker")
    setMessages(seed)
    setWorking(null)
    setScrollerKey((k) => k + 1)
  }

  const bug1 = () => {
    clearTimers()
    log(
      "=== BUG 1: send viewport-filling prompt (45 lines) + working indicator, one commit ===",
      "marker",
    )
    setMessages((m) => [
      ...m,
      { id: `u${Date.now()}`, role: "user", text: lines("Pasted case text,", 45) },
    ])
    setWorking({ badge: false, status: false })
  }

  const bug2 = () => {
    clearTimers()
    log(
      "=== BUG 2: send short prompt (real height < 10rem placeholder, so Bug 1 cannot fire) + working indicator ===",
      "marker",
    )
    setMessages((m) => [
      ...m,
      { id: `u${Date.now()}`, role: "user", text: lines("Short prompt,", 7) },
    ])
    setWorking({ badge: false, status: false })
    timers.current.push(
      window.setTimeout(() => {
        log(
          "=== working indicator grows (activity panel appears — zero reply text so far) ===",
          "marker",
        )
        setWorking({ badge: true, status: false })
      }, 1500),
      window.setTimeout(() => {
        log(
          "=== working indicator grows (approval card + status line — still zero reply text) ===",
          "marker",
        )
        setWorking({ badge: true, status: true })
      }, 3000),
      window.setTimeout(() => {
        log(
          "=== first reply chunk streams — reader should still be anchored, but follow-bottom already owns the viewport ===",
          "marker",
        )
        // Appended in its own commit, and the working row stays mounted:
        // unmounting it in the SAME commit would instead trigger #11128's
        // oldest-unregistered-anchor misfire (see README) and hide this
        // bug's outcome.
        setMessages((m) => [
          ...m,
          {
            id: `a${Date.now()}`,
            role: "assistant",
            text: lines("Streamed reply,", 10),
          },
        ])
      }, 4500),
    )
  }

  const bug3 = () => {
    clearTimers()
    log(
      '=== BUG 3: remount ("reopen saved thread") with defaultScrollPosition="last-anchor" and an overflowing last reply ===',
      "marker",
    )
    setWorking(null)
    setMessages([
      ...seed,
      { id: "b3u", role: "user", text: "Saved-thread question?" },
      { id: "b3a", role: "assistant", text: lines("Saved-thread overflowing answer,", 60) },
    ])
    setScrollerKey((k) => k + 1)
    timers.current.push(
      window.setTimeout(() => {
        const vp = document.querySelector<HTMLElement>(".viewport")
        const anchor = document.querySelector<HTMLElement>('[data-message-id="b3u"]')
        if (!vp || !anchor) return
        const top = Math.round(
          anchor.getBoundingClientRect().top - vp.getBoundingClientRect().top,
        )
        const max = vp.scrollHeight - vp.clientHeight
        log(
          `OPENED AT: scrollTop ${Math.round(vp.scrollTop)} of max ${max}; anchored row viewport-relative top ${top} ` +
            `(expected: anchored near the top; buggy: at the very end)`,
          "marker",
        )
      }, 800),
    )
  }

  return (
    <div className="page">
      <div className="left">
        <div className="controls">
          <button type="button" onClick={bug1}>
            Bug 1: send viewport-filling prompt
          </button>
          <button type="button" onClick={bug2}>
            Bug 2: send prompt leaving small spacer
          </button>
          <button type="button" onClick={bug3}>
            Bug 3: reopen with last-anchor
          </button>
          <button type="button" onClick={reset}>
            Reset
          </button>
          <label>
            <input
              type="checkbox"
              checked={registryItemStyling}
              onChange={(e) => {
                setRegistryItemStyling(e.target.checked)
                reset()
              }}
            />
            registry item styling (content-visibility)
          </label>
        </div>
        <div className="card">
          <MessageScroller.Provider
            key={scrollerKey}
            autoScroll
            defaultScrollPosition="last-anchor"
          >
            <MessageScroller.Root className="root">
              <MessageScroller.Viewport className="viewport">
                <MessageScroller.Content
                  className="content"
                  spacerClassName="spacer"
                >
                  {messages.map((m) => (
                    <MessageScroller.Item
                      key={m.id}
                      messageId={m.id}
                      scrollAnchor={m.role === "user"}
                      className={itemClass}
                    >
                      <div className={`bubble ${m.role}`}>{m.text}</div>
                    </MessageScroller.Item>
                  ))}
                  {working && (
                    <MessageScroller.Item messageId="working" className="item">
                      <div className="working">
                        <div>Working…</div>
                        {working.badge && (
                          <div className="badge">
                            <div>▶ Analyzing documents (5 activities)</div>
                            <div>• Parsing referral_letter.pdf</div>
                            <div>• Parsing hrct_report.pdf</div>
                            <div>• Parsing pft_series.pdf</div>
                            <div>• Extracting exposure history</div>
                            <div>• Cross-checking serology</div>
                          </div>
                        )}
                        {working.status && (
                          <>
                            <div className="badge">
                              ⏸ Waiting for approval:
                              <br />
                              run batch extraction over 12 documents?
                            </div>
                            <div className="status">Reading report_2.pdf …</div>
                          </>
                        )}
                      </div>
                    </MessageScroller.Item>
                  )}
                </MessageScroller.Content>
              </MessageScroller.Viewport>
              <MessageScroller.Button className="jump">
                Jump to latest
              </MessageScroller.Button>
            </MessageScroller.Root>
          </MessageScroller.Provider>
        </div>
      </div>
      <div className="overlay">
        <h2>Instrumentation log</h2>
        <pre id="log" />
      </div>
    </div>
  )
}
