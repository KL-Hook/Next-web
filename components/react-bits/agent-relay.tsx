"use client"

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react"

export type RelayAgent = {
  id: string
  name: string
  task?: string
  detail?: string
  color?: string
  icon?: ReactNode
  disabled?: boolean
}

export interface AgentRelayProps {
  agents: RelayAgent[]
  value?: string
  defaultValue?: string
  onChange?: (id: string) => void
  label?: string
  ariaLabel?: string
  duration?: number
  spacing?: number
  showTasks?: boolean
  colored?: boolean
  disabled?: boolean
  hubIcon?: ReactNode
  className?: string
}

const SEGMENTS = [0.36, 0.22, 0.11, 0.04]
const WIRE_WIDTH = 108
const CARD_HEIGHT = 56

function HubMark() {
  return (
    <svg
      viewBox="0 0 28 28"
      width="26"
      height="26"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      {[0, 90, 180, 270].map((angle) => (
        <path
          key={angle}
          d="M14 14C14 3 19 1 22 4C26 8 20 14 14 14Z"
          transform={`rotate(${angle} 14 14)`}
        />
      ))}
    </svg>
  )
}

export default function AgentRelay({
  agents,
  value,
  defaultValue,
  onChange,
  label,
  ariaLabel,
  duration = 720,
  spacing = 10,
  showTasks = true,
  colored = true,
  disabled = false,
  hubIcon,
  className = "",
}: AgentRelayProps) {
  const [local, setLocal] = useState(defaultValue)
  const available = agents.filter((agent) => !agent.disabled)
  const selected =
    agents.find((agent) => agent.id === (value ?? local) && !agent.disabled) ??
    available[0]
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const trailRef = useRef<SVGGElement>(null)
  const hubRef = useRef<HTMLSpanElement>(null)
  const targetRef = useRef<HTMLSpanElement>(null)
  const detailId = useId()

  const gap = Math.max(0, spacing)
  const step = CARD_HEIGHT + gap
  const total = agents.length * step - gap
  const wire = (index: number) => {
    const y = index * step + CARD_HEIGHT / 2
    return `M0 ${total / 2} C ${WIRE_WIDTH * 0.56} ${total / 2} ${WIRE_WIDTH * 0.4} ${y} ${WIRE_WIDTH} ${y}`
  }
  const selectedIndex = selected ? agents.indexOf(selected) : -1
  const selectedWire = selectedIndex >= 0 ? wire(selectedIndex) : ""

  const styleFor = (agent?: RelayAgent) =>
    ({
      "--ar-tint": colored && agent?.color ? agent.color : "var(--foreground)",
    }) as CSSProperties

  useEffect(() => {
    const trails = trailRef.current
    const hub = hubRef.current
    const target = targetRef.current
    if (
      !trails ||
      !hub ||
      !target ||
      !duration ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return
    const ms = Math.max(120, duration)
    const trailAnimations = Array.from(trails.children).map((path, index) => {
      const length = SEGMENTS[index]
      return path.animate(
        [
          { strokeDashoffset: String(0.08 + length), opacity: 0 },
          { strokeDashoffset: String(length - 0.31), opacity: 1, offset: 0.26 },
          { strokeDashoffset: String(length - 0.94), opacity: 1, offset: 0.72 },
          { strokeDashoffset: String(length - 1.42), opacity: 0 },
        ],
        { duration: ms, easing: "cubic-bezier(.36,0,.26,1)" }
      )
    })
    const spin = hub.animate(
      [{ transform: "rotate(0deg)" }, { transform: "rotate(90deg)" }],
      {
        duration: ms * 0.84,
        easing: "cubic-bezier(.2,.82,.22,1)",
      }
    )
    const arrival = target.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(0.9)", offset: 0.28 },
        { transform: "scale(1.09)", offset: 0.58 },
        { transform: "scale(1)" },
      ],
      { delay: ms * 0.5, duration: ms * 0.63 }
    )
    return () => {
      trailAnimations.forEach((animation) => animation.cancel())
      spin.cancel()
      arrival.cancel()
    }
  }, [selected?.id, duration])

  if (!agents.length) return null

  const choose = (agent: RelayAgent) => {
    if (disabled || agent.disabled || selected?.id === agent.id) return
    if (value === undefined) setLocal(agent.id)
    onChange?.(agent.id)
  }

  return (
    <div
      className={`agent-relay ${className}`.trim()}
      style={styleFor(selected)}
      role="radiogroup"
      aria-label={ariaLabel ?? label ?? "关系示意图"}
      aria-disabled={disabled || undefined}
    >
      <div className="agent-relay-board">
        <div className="agent-relay-hub-wrap">
          <div className="agent-relay-hub">
            <span
              ref={hubRef}
              className="agent-relay-hub-icon"
              aria-hidden="true"
            >
              {hubIcon ?? <HubMark />}
            </span>
          </div>
          {label ? <span className="agent-relay-label">{label}</span> : null}
        </div>

        <svg
          className="agent-relay-wires"
          viewBox={`0 0 ${WIRE_WIDTH} ${total}`}
          style={{ height: total }}
          preserveAspectRatio="none"
          aria-hidden="true"
          fill="none"
        >
          {agents.map((agent, index) => (
            <path
              key={agent.id}
              d={wire(index)}
              stroke="currentColor"
              opacity="0.16"
              strokeWidth="1.4"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {selected ? (
            <g stroke="var(--ar-tint)" strokeWidth="1.8" strokeLinecap="round">
              <path
                d={selectedWire}
                opacity="0.85"
                vectorEffect="non-scaling-stroke"
              />
              <g ref={trailRef}>
                {SEGMENTS.map((length, index) => (
                  <path
                    key={length}
                    d={selectedWire}
                    pathLength="1"
                    stroke={index === SEGMENTS.length - 1 ? "white" : undefined}
                    strokeOpacity={
                      index === SEGMENTS.length - 1 ? 0.95 : 0.32 + index * 0.22
                    }
                    strokeWidth={4.2 - index * 0.7}
                    strokeDasharray={`${length} 2`}
                    strokeDashoffset=".45"
                    opacity="0"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </g>
            </g>
          ) : null}
        </svg>

        <div className="agent-relay-list" style={{ gap }}>
          {agents.map((agent, index) => {
            const active = selected?.id === agent.id
            return (
              <button
                key={agent.id}
                ref={(node) => {
                  refs.current[index] = node
                }}
                type="button"
                role="radio"
                aria-checked={active}
                aria-describedby={active && agent.detail ? detailId : undefined}
                tabIndex={active ? 0 : -1}
                disabled={disabled || agent.disabled}
                className="agent-relay-card"
                style={{ ...styleFor(agent), height: CARD_HEIGHT }}
                onClick={() => choose(agent)}
                onKeyDown={(event) => {
                  const keys = [
                    "ArrowDown",
                    "ArrowRight",
                    "ArrowUp",
                    "ArrowLeft",
                    "Home",
                    "End",
                  ]
                  if (!keys.includes(event.key)) return
                  event.preventDefault()
                  if (!available.length) return
                  const forward =
                    event.key === "ArrowDown" || event.key === "ArrowRight"
                  const next =
                    event.key === "Home"
                      ? available[0]
                      : event.key === "End"
                        ? available[available.length - 1]
                        : available[
                            (Math.max(0, available.indexOf(agent)) +
                              (forward ? 1 : -1) +
                              available.length) %
                              available.length
                          ]
                  if (!next) return
                  refs.current[agents.indexOf(next)]?.focus()
                  choose(next)
                }}
              >
                <span
                  ref={active ? targetRef : undefined}
                  className="agent-relay-icon"
                  aria-hidden="true"
                >
                  {agent.icon ?? <HubMark />}
                </span>
                <span className="agent-relay-text">
                  <span className="agent-relay-name">{agent.name}</span>
                  {showTasks && agent.task ? (
                    <span className="agent-relay-task">{agent.task}</span>
                  ) : null}
                </span>
                <span className="agent-relay-dot" aria-hidden="true" />
              </button>
            )
          })}
        </div>
      </div>

      {selected?.detail ? (
        <div
          id={detailId}
          className="agent-relay-detail"
          style={styleFor(selected)}
          aria-live="polite"
        >
          <span className="agent-relay-detail-dot" aria-hidden="true" />
          <span className="agent-relay-detail-name">{selected.name}</span>
          <span className="agent-relay-detail-text">{selected.detail}</span>
        </div>
      ) : null}
    </div>
  )
}
