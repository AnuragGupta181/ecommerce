import * as React from "react"

// Converted from a Framer code component "MarketStall" — an artisan market-stall product
// section with awning, bunting, basket toss, sunlight motes. Framer/motion dependencies
// removed; motion reproduced with CSS transitions/keyframes and an IntersectionObserver.

interface ProductItem {
    image?: {
        src?: string
        srcSet?: string
        alt?: string
    }
    name: string
    price: string
}

interface FontLike {
    fontSize?: string | number
    lineHeight?: string | number
    letterSpacing?: string | number
    fontFamily?: string
    fontWeight?: number
    fontStyle?: "normal" | "italic"
    textAlign?: "left" | "center" | "right"
}

interface GhostItem {
    id: number
    src: string
    fromX: number
    fromY: number
    toX: number
    toY: number
}

export interface MarketStallProps {
    products?: ProductItem[]
    stallStyle?: "Rustic Oak" | "Weathered Pine" | "Painted Blue"
    awningColorA?: string
    awningColorB?: string
    stripeCount?: number
    chalkPriceTags?: boolean
    basketAddAnimation?: boolean
    bunting?: boolean
    breezeSway?: boolean
    sunlightMotes?: boolean
    categoryLabel?: string
    shopkeeperNote?: string
    basketColor?: string
    backgroundTop?: string
    backgroundBottom?: string
    headingFont?: FontLike
    bodyFont?: FontLike
    priceFont?: FontLike
    buttonFont?: FontLike
    style?: React.CSSProperties
}

const defaultProducts: ProductItem[] = [
    {
        image: {
            src: "https://framerusercontent.com/images/f9RiWoNpmlCMqVRIHz8l8wYfeI.jpg",
            alt: "Sourdough loaf",
        },
        name: "Sourdough Loaf",
        price: "$8",
    },
    {
        image: {
            src: "https://framerusercontent.com/images/2uTNEj5aTl2K3NJaEFWMbnrA.jpg",
            alt: "Wildflower honey",
        },
        name: "Wildflower Honey",
        price: "$12",
    },
    {
        image: {
            src: "https://framerusercontent.com/images/BYnxEV1zjYb9bhWh1IwBZ1ZoS60.jpg",
            alt: "Heirloom tomatoes",
        },
        name: "Heirloom Tomatoes",
        price: "$6",
    },
    {
        image: {
            src: "https://framerusercontent.com/images/aNsAT3jCvt4zglbWCUoFe33Q.jpg",
            alt: "Fresh basil",
        },
        name: "Fresh Basil",
        price: "$4",
    },
]

const stylePresets = {
    "Rustic Oak": {
        woodA: "#6b4a2b",
        woodB: "#8a5a2f",
        woodC: "#b5793f",
        sign: "#7d4e2a",
    },
    "Weathered Pine": {
        woodA: "#7a5b3f",
        woodB: "#977351",
        woodC: "#b8926f",
        sign: "#6e5c4b",
    },
    "Painted Blue": {
        woodA: "#446178",
        woodB: "#5d7f98",
        woodC: "#8daac0",
        sign: "#39556d",
    },
}

const buntingColors = ["#d96c4f", "#f0bc74", "#84a866", "#6f8fb3", "#f4e7cd"]

function fontStyle(font?: FontLike): React.CSSProperties {
    return {
        fontSize: font?.fontSize,
        lineHeight: font?.lineHeight,
        letterSpacing: font?.letterSpacing,
        fontFamily: font?.fontFamily,
        fontWeight: font?.fontWeight,
        fontStyle: font?.fontStyle,
        textAlign: font?.textAlign,
    }
}

export const MarketStall = (props: MarketStallProps) => {
    const {
        products = defaultProducts,
        stallStyle = "Rustic Oak",
        awningColorA = "#b94b3e",
        awningColorB = "#f4e7cd",
        stripeCount = 12,
        chalkPriceTags = true,
        basketAddAnimation = true,
        bunting = true,
        breezeSway = true,
        sunlightMotes = true,
        categoryLabel = "Market Fresh",
        shopkeeperNote = "Freshly picked this morning. Ask about today's bread and honey pairing!",
        basketColor = "#a66a33",
        backgroundTop = "#fdf3e3",
        backgroundBottom = "#f6dcb8",
        headingFont = {
            fontSize: "32px",
            fontWeight: 600,
            letterSpacing: "-0.03em",
            lineHeight: "1em",
        },
        bodyFont = {
            fontSize: "15px",
            fontWeight: 500,
            letterSpacing: "-0.01em",
            lineHeight: "1.3em",
        },
        priceFont = {
            fontSize: "14px",
            fontWeight: 600,
            letterSpacing: "0.01em",
            lineHeight: "1em",
        },
        buttonFont = {
            fontSize: "14px",
            fontWeight: 600,
            letterSpacing: "-0.01em",
            lineHeight: "1em",
        },
        style,
    } = props

    const rootRef = React.useRef<HTMLElement | null>(null)
    const basketRef = React.useRef<HTMLDivElement | null>(null)
    const [inView, setInView] = React.useState(false)
    const isStatic = false
    const uid = React.useMemo(() => Math.random().toString(36).slice(2), [])
    const [prefersReducedMotion, setPrefersReducedMotion] =
        React.useState(false)
    const [basketCount, setBasketCount] = React.useState(0)
    const [ghosts, setGhosts] = React.useState<GhostItem[]>([])
    const [basketBumpTick, setBasketBumpTick] = React.useState(0)
    const [containerWidth, setContainerWidth] = React.useState(0)

    React.useEffect(() => {
        const el = rootRef.current
        if (!el) return
        if (typeof IntersectionObserver === "undefined") {
            setInView(true)
            return
        }
        const observer = new IntersectionObserver(
            ([entry]) => setInView(entry.isIntersecting),
            { rootMargin: "-10% 0px -10% 0px" }
        )
        observer.observe(el)
        return () => observer.disconnect()
    }, [])

    React.useEffect(() => {
        if (typeof window !== "undefined") {
            const mediaQuery = window.matchMedia(
                "(prefers-reduced-motion: reduce)"
            )
            const update = () =>
                React.startTransition(() =>
                    setPrefersReducedMotion(mediaQuery.matches)
                )
            update()
            mediaQuery.addEventListener("change", update)
            return () => mediaQuery.removeEventListener("change", update)
        } else {
            React.startTransition(() => setPrefersReducedMotion(false))
        }
    }, [])

    React.useEffect(() => {
        const element = rootRef.current
        if (!element) return
        if (
            typeof window !== "undefined" &&
            typeof ResizeObserver !== "undefined"
        ) {
            const observer = new ResizeObserver((entries) => {
                const entry = entries[0]
                if (!entry) return
                const nextWidth = Math.round(entry.contentRect.width)
                React.startTransition(() => {
                    setContainerWidth((prev) =>
                        prev !== nextWidth ? nextWidth : prev
                    )
                })
            })
            observer.observe(element)
            const initialWidth = Math.round(
                element.getBoundingClientRect().width
            )
            React.startTransition(() => {
                setContainerWidth((prev) =>
                    prev !== initialWidth ? initialWidth : prev
                )
            })
            return () => observer.disconnect()
        } else {
            const fallbackWidth = Math.round(
                element.getBoundingClientRect().width
            )
            React.startTransition(() => {
                setContainerWidth((prev) =>
                    prev !== fallbackWidth ? fallbackWidth : prev
                )
            })
        }
    }, [])

    const palette = React.useMemo(() => {
        return stylePresets[stallStyle] ?? stylePresets["Rustic Oak"]
    }, [stallStyle])

    const motionAllowed = !isStatic && inView && !prefersReducedMotion
    const breezeActive = motionAllowed && breezeSway
    const motesActive = motionAllowed && sunlightMotes
    const isPhone = containerWidth > 0 && containerWidth < 480
    const isTablet = containerWidth >= 480 && containerWidth < 768
    const scaleFactor = isPhone ? 0.72 : isTablet ? 0.86 : 1
    const productColumns = isPhone ? 2 : isTablet ? 3 : undefined

    const headingFontSize = React.useMemo(() => {
        const source = headingFont?.fontSize
        const base =
            typeof source === "number"
                ? source
                : Number.parseFloat(typeof source === "string" ? source : "32")
        const safe = Number.isFinite(base) ? base : 32
        return `${Math.max(20, Math.round(safe * scaleFactor))}px`
    }, [headingFont, scaleFactor])

    const motes = React.useMemo(
        () =>
            Array.from({ length: 14 }, (_, i) => ({
                id: i,
                left: 6 + i * 6.3,
                delay: (i % 7) * 0.9,
                duration: 10 + (i % 4) * 3,
                size: 4 + (i % 3) * 2,
                drift: 8 + (i % 5) * 5,
            })),
        []
    )

    const awningStripeBackground = React.useMemo(() => {
        const safeCount = Math.max(2, Math.round(stripeCount))
        const stripeWidth = 100 / safeCount
        return `repeating-linear-gradient(90deg, ${awningColorA} 0%, ${awningColorA} ${stripeWidth}%, ${awningColorB} ${stripeWidth}%, ${awningColorB} ${stripeWidth * 2}%)`
    }, [awningColorA, awningColorB, stripeCount])

    const handleAdd = React.useCallback(
        (event: React.MouseEvent<HTMLButtonElement>, product: ProductItem) => {
            React.startTransition(() => {
                setBasketCount((prev) => prev + 1)
            })

            if (
                !basketAddAnimation ||
                !motionAllowed ||
                !rootRef.current ||
                !basketRef.current
            ) {
                React.startTransition(() => {
                    setBasketBumpTick((prev) => prev + 1)
                })
                return
            }

            const buttonRect = event.currentTarget.getBoundingClientRect()
            const basketRect = basketRef.current.getBoundingClientRect()
            const rootRect = rootRef.current.getBoundingClientRect()

            const fromX =
                buttonRect.left + buttonRect.width * 0.5 - rootRect.left
            const fromY =
                buttonRect.top + buttonRect.height * 0.5 - rootRect.top
            const toX = basketRect.left + basketRect.width * 0.5 - rootRect.left
            const toY = basketRect.top + basketRect.height * 0.5 - rootRect.top

            const id = Date.now() + Math.round(Math.random() * 10000)
            const src =
                product.image?.src || defaultProducts[0].image?.src || ""

            React.startTransition(() => {
                setGhosts((prev) => [
                    ...prev,
                    { id, src, fromX, fromY, toX, toY },
                ])
            })
        },
        [basketAddAnimation, motionAllowed]
    )

    const renderPrice = React.useCallback(
        (price: string, idx: number) => {
            if (!chalkPriceTags) {
                return (
                    <span
                        style={{
                            ...fontStyle(priceFont),
                            color: "#2f3a3a",
                            fontWeight: 700,
                        }}
                    >
                        {price}
                    </span>
                )
            }

            const baseRot = idx % 2 === 0 ? -4 : 4
            const hoverRot = idx % 2 === 0 ? -1 : 1

            return (
                <div
                    className={motionAllowed ? `ms-price-${uid}` : undefined}
                    style={
                        {
                            background: "#2f3a3a",
                            color: "#f6f3ea",
                            borderRadius: 8,
                            padding: "6px 10px",
                            display: "inline-flex",
                            flexShrink: 0,
                            maxWidth: "100%",
                            alignItems: "center",
                            gap: 6,
                            transform: `rotate(${baseRot}deg)`,
                            boxShadow: "0 4px 12px rgba(0,0,0,0.18)",
                            "--ms-pt-base": `rotate(${baseRot}deg)`,
                            "--ms-pt-hover": `rotate(${hoverRot}deg) scale(1.06)`,
                        } as React.CSSProperties
                    }
                >
                    <span style={{ ...fontStyle(priceFont), color: "#f6f3ea" }}>
                        {price}
                    </span>
                    <span style={{ fontSize: 10, opacity: 0.8 }}>✶</span>
                </div>
            )
        },
        [chalkPriceTags, motionAllowed, priceFont, uid]
    )

    return (
        <section
            ref={rootRef}
            style={{
                position: "relative",
                width: "100%",
                maxWidth: "100%",
                minHeight: "100%",
                overflow: "hidden",
                borderRadius: 24,
                padding: `${Math.max(16, Math.round(28 * scaleFactor))}px ${Math.max(
                    12,
                    Math.round(24 * scaleFactor)
                )}px ${Math.max(16, Math.round(28 * scaleFactor))}px ${Math.max(
                    12,
                    Math.round(24 * scaleFactor)
                )}px`,
                boxSizing: "border-box",
                background: `linear-gradient(180deg, ${backgroundTop} 0%, ${backgroundBottom} 100%)`,
                border: `1px solid ${palette.woodC}55`,
                boxShadow: "0 20px 50px rgba(85, 48, 16, 0.15)",
                ...style,
            }}
        >
            <style>{`
                @keyframes marketSway-${uid} {
                    0%, 100% { transform: rotate(-1.3deg); }
                    50% { transform: rotate(1.3deg); }
                }
                @keyframes marketRuffle-${uid} {
                    0%, 100% { transform: skewX(0deg) scaleY(1); }
                    50% { transform: skewX(0.8deg) scaleY(1.02); }
                }
                @keyframes signSwing-${uid} {
                    0%, 100% { transform: rotate(-1.8deg); }
                    50% { transform: rotate(1.8deg); }
                }
                @keyframes moteDrift-${uid} {
                    0% { transform: translate3d(0px, 18px, 0); opacity: 0; }
                    20% { opacity: 0.45; }
                    100% { transform: translate3d(var(--dx), -180px, 0); opacity: 0; }
                }
                @keyframes ms-basketbump-${uid} {
                    0% { transform: scale(1, 1); }
                    50% { transform: scale(1.1, 0.9); }
                    100% { transform: scale(1, 1); }
                }
                @keyframes ms-badgepop-${uid} {
                    0% { transform: scale(1); }
                    50% { transform: scale(1.2); }
                    100% { transform: scale(1); }
                }
                @keyframes ms-ghost-${uid} {
                    0% { transform: translate(var(--gx0), var(--gy0)) scale(1) rotate(-8deg); opacity: 0.95; }
                    50% { transform: translate(var(--gxm), var(--gym)) scale(0.92) rotate(4deg); opacity: 1; }
                    100% { transform: translate(var(--gx1), var(--gy1)) scale(0.52) rotate(8deg); opacity: 0.2; }
                }
                .ms-price-${uid} { transform: var(--ms-pt-base); transition: transform 0.2s ease; }
                .ms-price-${uid}:hover { transform: var(--ms-pt-hover); }
                .ms-prod-${uid} { transition: transform 0.2s ease; }
                .ms-prod-${uid}:hover { transform: translateY(-6px); }
            `}</style>

            <div
                style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    height: 140,
                    background:
                        "radial-gradient(ellipse at top, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0) 65%)",
                    pointerEvents: "none",
                }}
            />

            {motesActive && (
                <div
                    style={{
                        position: "absolute",
                        inset: 0,
                        pointerEvents: "none",
                    }}
                >
                    {motes.map((mote) => (
                        <span
                            key={mote.id}
                            style={
                                {
                                    position: "absolute",
                                    bottom: 8,
                                    left: `${mote.left}%`,
                                    width: Math.max(
                                        2,
                                        Math.round(mote.size * scaleFactor)
                                    ),
                                    height: Math.max(
                                        2,
                                        Math.round(mote.size * scaleFactor)
                                    ),
                                    borderRadius: 999,
                                    background: "rgba(255, 255, 236, 0.7)",
                                    filter: "blur(0.4px)",
                                    animation: `moteDrift-${uid} ${mote.duration}s linear ${mote.delay}s infinite`,
                                    transform: "translate3d(0,0,0)",
                                    "--dx": `${mote.drift}px`,
                                } as React.CSSProperties
                            }
                        />
                    ))}
                </div>
            )}

            <div style={{ position: "relative", zIndex: 2 }}>
                {bunting && (
                    <div
                        style={{
                            position: "relative",
                            display: "flex",
                            gap: Math.max(1, Math.round(2 * scaleFactor)),
                            justifyContent: "center",
                            alignItems: "flex-start",
                            marginBottom: Math.max(
                                6,
                                Math.round(8 * scaleFactor)
                            ),
                            transformOrigin: "50% 0%",
                            animation: breezeActive
                                ? `marketSway-${uid} 4.2s ease-in-out infinite`
                                : "none",
                        }}
                    >
                        {Array.from({ length: 15 }).map((_, i) => (
                            <div
                                key={i}
                                style={{
                                    width: 0,
                                    height: 0,
                                    borderLeft: `${Math.max(6, Math.round(10 * scaleFactor))}px solid transparent`,
                                    borderRight: `${Math.max(6, Math.round(10 * scaleFactor))}px solid transparent`,
                                    borderTop: `${Math.max(12, Math.round(20 * scaleFactor))}px solid ${buntingColors[i % buntingColors.length]}`,
                                    filter: "drop-shadow(0 1px 0 rgba(0,0,0,0.15))",
                                }}
                            />
                        ))}
                    </div>
                )}

                <div
                    style={{
                        position: "relative",
                        width: "100%",
                        background: awningStripeBackground,
                        border: `2px solid ${palette.woodA}`,
                        borderRadius: "14px 14px 0 0",
                        height: Math.max(52, Math.round(82 * scaleFactor)),
                        animation: breezeActive
                            ? `marketRuffle-${uid} 3.6s ease-in-out infinite`
                            : "none",
                    }}
                >
                    <div
                        style={{
                            position: "absolute",
                            left: 0,
                            right: 0,
                            bottom: -18,
                            display: "flex",
                            justifyContent: "space-between",
                            gap: 6,
                            padding: "0 4px",
                        }}
                    >
                        {Array.from({ length: 12 }).map((_, i) => (
                            <div
                                key={i}
                                style={{
                                    width: "8.3%",
                                    height: 24,
                                    borderRadius: "0 0 100px 100px",
                                    background:
                                        i % 2 === 0 ? awningColorA : awningColorB,
                                    border: `2px solid ${palette.woodA}`,
                                    borderTop: "none",
                                }}
                            />
                        ))}
                    </div>
                </div>

                <div
                    style={{
                        margin: `${Math.max(14, Math.round(26 * scaleFactor))}px auto ${Math.max(
                            10,
                            Math.round(16 * scaleFactor)
                        )}px auto`,
                        width: "max-content",
                        maxWidth: "100%",
                        background: palette.sign,
                        color: "#f7ead2",
                        border: `3px solid ${palette.woodA}`,
                        borderRadius: 12,
                        padding: "10px 16px",
                        transformOrigin: "50% 0%",
                        animation: breezeActive
                            ? `signSwing-${uid} 5.2s ease-in-out infinite`
                            : "none",
                        boxShadow: "0 6px 18px rgba(0,0,0,0.2)",
                    }}
                >
                    <div
                        style={{
                            ...fontStyle(headingFont),
                            fontSize: headingFontSize,
                            minWidth: "max-content",
                            color: "#f7ead2",
                        }}
                    >
                        {categoryLabel}
                    </div>
                </div>

                <div
                    style={{
                        width: "100%",
                        background: `linear-gradient(180deg, ${palette.woodC} 0%, ${palette.woodB} 100%)`,
                        border: `3px solid ${palette.woodA}`,
                        borderRadius: 16,
                        padding: Math.max(10, Math.round(16 * scaleFactor)),
                        boxSizing: "border-box",
                    }}
                >
                    <div
                        style={{
                            display: "grid",
                            width: "100%",
                            gridTemplateColumns: productColumns
                                ? `repeat(${productColumns}, minmax(0, 1fr))`
                                : "repeat(auto-fit, minmax(220px, 1fr))",
                            gap: Math.max(10, Math.round(14 * scaleFactor)),
                        }}
                    >
                        {products.map((product, index) => {
                            const image =
                                product.image ||
                                defaultProducts[index % defaultProducts.length]
                                    .image

                            return (
                                <article
                                    key={`${product.name}-${index}`}
                                    className={
                                        motionAllowed
                                            ? `ms-prod-${uid}`
                                            : undefined
                                    }
                                    style={{
                                        width: "100%",
                                        background: `linear-gradient(180deg, ${palette.woodB} 0%, ${palette.woodA} 100%)`,
                                        border: `2px solid ${palette.woodA}`,
                                        borderRadius: 14,
                                        padding: Math.max(
                                            8,
                                            Math.round(10 * scaleFactor)
                                        ),
                                        boxShadow:
                                            "inset 0 0 0 2px rgba(255,255,255,0.08)",
                                        boxSizing: "border-box",
                                        minWidth: 0,
                                    }}
                                >
                                    <div
                                        style={{
                                            background: "#fff7eb",
                                            borderRadius: 10,
                                            overflow: "hidden",
                                            border: `1px solid ${palette.woodC}`,
                                        }}
                                    >
                                        <img
                                            src={image?.src}
                                            srcSet={image?.srcSet}
                                            alt={image?.alt || product.name}
                                            style={{
                                                width: "100%",
                                                height: Math.max(
                                                    94,
                                                    Math.round(140 * scaleFactor)
                                                ),
                                                objectFit: "cover",
                                                display: "block",
                                            }}
                                        />
                                    </div>

                                    <div
                                        style={{
                                            marginTop: 10,
                                            display: "flex",
                                            justifyContent: "space-between",
                                            alignItems: "flex-start",
                                            flexWrap: "wrap",
                                            gap: 8,
                                        }}
                                    >
                                        <h3
                                            style={{
                                                ...fontStyle(bodyFont),
                                                margin: 0,
                                                color: "#fff4df",
                                                minWidth: 0,
                                                flex: 1,
                                            }}
                                        >
                                            {product.name}
                                        </h3>
                                        {renderPrice(product.price, index)}
                                    </div>

                                    <button
                                        type="button"
                                        aria-label={`Add ${product.name} to basket`}
                                        onClick={(event) =>
                                            handleAdd(event, product)
                                        }
                                        style={{
                                            marginTop: 10,
                                            width: "100%",
                                            border: "none",
                                            background: "#f8e6c5",
                                            color: palette.woodA,
                                            borderRadius: 10,
                                            padding: "10px 12px",
                                            cursor: "pointer",
                                            ...fontStyle(buttonFont),
                                        }}
                                    >
                                        Add to basket
                                    </button>
                                </article>
                            )
                        })}
                    </div>
                </div>

                <aside
                    style={{
                        marginTop: Math.max(10, Math.round(14 * scaleFactor)),
                        width: "100%",
                        maxWidth: isPhone || isTablet ? "100%" : 460,
                        background:
                            "linear-gradient(180deg, #fffdf6 0%, #f7ecd8 100%)",
                        border: `1px solid ${palette.woodC}`,
                        borderRadius: 12,
                        padding: `${Math.max(10, Math.round(12 * scaleFactor))}px ${Math.max(
                            10,
                            Math.round(14 * scaleFactor)
                        )}px`,
                        boxShadow: "0 5px 14px rgba(57, 31, 9, 0.12)",
                        boxSizing: "border-box",
                    }}
                >
                    <div style={{ ...fontStyle(bodyFont), color: "#6e4b2b" }}>
                        {shopkeeperNote}
                    </div>
                </aside>
            </div>

            <div
                ref={basketRef}
                style={{
                    position: "absolute",
                    right: Math.max(10, Math.round(16 * scaleFactor)),
                    bottom: Math.max(10, Math.round(16 * scaleFactor)),
                    width: Math.max(56, Math.round(78 * scaleFactor)),
                    height: Math.max(42, Math.round(58 * scaleFactor)),
                    zIndex: 7,
                }}
            >
                <div
                    key={basketBumpTick}
                    style={{
                        position: "relative",
                        width: "100%",
                        height: "100%",
                        borderRadius: "14px 14px 22px 22px",
                        border: `3px solid ${palette.woodA}`,
                        background: `repeating-linear-gradient(90deg, ${basketColor} 0px, ${basketColor} 8px, #d3975e 8px, #d3975e 14px)`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        boxShadow: "0 10px 18px rgba(0,0,0,0.22)",
                        animation:
                            motionAllowed && basketBumpTick
                                ? `ms-basketbump-${uid} 0.28s ease`
                                : undefined,
                    }}
                >
                    <div
                        style={{
                            position: "absolute",
                            top: -15,
                            left: 14,
                            right: 14,
                            height: 13,
                            border: `3px solid ${palette.woodA}`,
                            borderBottom: "none",
                            borderRadius: "20px 20px 0 0",
                        }}
                    />
                    <div
                        style={{
                            ...fontStyle(buttonFont),
                            color: "#fff7e7",
                        }}
                    >
                        Basket
                    </div>
                    <div
                        key={basketBumpTick}
                        style={{
                            position: "absolute",
                            top: -12,
                            right: -10,
                            width: 26,
                            height: 26,
                            borderRadius: 999,
                            background: "#d5534c",
                            color: "#ffffff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 12,
                            fontWeight: 700,
                            border: "2px solid #fff7e7",
                            animation:
                                motionAllowed && basketBumpTick
                                    ? `ms-badgepop-${uid} 0.28s ease`
                                    : undefined,
                        }}
                    >
                        {basketCount}
                    </div>
                </div>
            </div>

            {ghosts.map((ghost) => (
                <img
                    key={ghost.id}
                    src={ghost.src}
                    alt=""
                    style={
                        {
                            position: "absolute",
                            left: 0,
                            top: 0,
                            width: 34,
                            height: 34,
                            borderRadius: 8,
                            objectFit: "cover",
                            zIndex: 9,
                            pointerEvents: "none",
                            boxShadow: "0 6px 14px rgba(0,0,0,0.25)",
                            "--gx0": `${ghost.fromX - 17}px`,
                            "--gy0": `${ghost.fromY - 17}px`,
                            "--gxm": `${ghost.fromX + (ghost.toX - ghost.fromX) * 0.5}px`,
                            "--gym": `${ghost.fromY - 90}px`,
                            "--gx1": `${ghost.toX - 12}px`,
                            "--gy1": `${ghost.toY - 16}px`,
                            animation: `ms-ghost-${uid} 0.7s ease-in-out both`,
                        } as React.CSSProperties
                    }
                    onAnimationEnd={() => {
                        React.startTransition(() => {
                            setGhosts((prev) =>
                                prev.filter((g) => g.id !== ghost.id)
                            )
                            setBasketBumpTick((prev) => prev + 1)
                        })
                    }}
                />
            ))}
        </section>
    )
}

MarketStall.displayName = "MarketStall"
