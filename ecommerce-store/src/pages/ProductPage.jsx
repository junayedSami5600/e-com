import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../lib/store'
import { taka, bn } from '../lib/format'
import ProductCard, { Placeholder } from '../components/ProductCard'

export default function ProductPage() {
  const { id } = useParams()
  const { db, addToCart } = useStore()
  const nav = useNavigate()
  const [img, setImg] = useState(0)
  const [qty, setQty] = useState(1)
  const p = db.products.find((x) => x.id === id && x.active !== false)
  if (!p) return <div className="wrap empty-sf" style={{ margin: '60px auto' }}>Product not found. <Link to="/shop">View all products</Link></div>

  const cat = db.categories.find((c) => c.id === p.categoryId)
  const brand = db.brands.find((b) => b.id === p.brandId)
  const off = p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0
  const out = p.stock <= 0
  const related = db.products.filter((x) => x.active !== false && x.id !== p.id && x.categoryId === p.categoryId).slice(0, 4)
  const s = db.settings
  const wa = s.whatsapp && `https://wa.me/${s.whatsapp}?text=${encodeURIComponent(`Hello, I want to know about "${p.name}" ..`)}`
  const imgs = p.images || []

  return (
    <div className="wrap pdp">
      <div className="crumb"><Link to="/">Home</Link> › {cat && <><Link to={'/shop?cat=' + cat.id}>{cat.name}</Link> › </>}<span>{p.name}</span></div>
      <div className="pdp-grid">
        <div className="gallery">
          <div className="g-main">{imgs[img] ? <img src={imgs[img]} alt={p.name} /> : <Placeholder cat={cat} />}{off > 0 && !out && <span className="tag off">{bn(off)}% off</span>}</div>
          {imgs.length > 1 && <div className="g-thumbs">{imgs.map((src, i) => <button key={i} className={i === img ? 'on' : ''} onClick={() => setImg(i)}><img src={src} alt="" /></button>)}</div>}
        </div>
        <div className="pdp-info">
          <h1>{p.name}</h1>
          <div className="meta">
            {brand && <span>Brand: <b>{brand.name}</b></span>}
            <span>Code: <b>{p.code}</b></span>
          </div>
          <div className="pdp-price"><b>{taka(p.price)}</b>{off > 0 && <s>{taka(p.oldPrice)}</s>}{off > 0 && <em>Save {taka(p.oldPrice - p.price)}</em>}</div>
          <div className={'stockline ' + (out ? 'out' : '')}>{out ? '❌ Out of stock' : p.stock <= s.lowStock ? `⚠️ Only ${bn(p.stock)}left` : '✅ In stock'}</div>
          {!out && (
            <div className="buy-row">
              <div className="qtybox lg">
                <button onClick={() => setQty(Math.max(1, qty - 1))}>−</button><span>{bn(qty)}</span><button onClick={() => setQty(Math.min(p.stock, qty + 1))}>+</button>
              </div>
              <button className="btn-sf" onClick={() => addToCart(p.id, qty)}>🛒 Add to cart</button>
              <button className="btn-sf alt" onClick={() => { addToCart(p.id, qty, false); nav('/checkout') }}>Buy now</button>
            </div>
          )}
          {wa && <a className="wa-link" href={wa} target="_blank" rel="noreferrer">💬 WhatsApp-Ask on</a>}
          <ul className="perks"><li>🚚 Home delivery</li><li>💵 Cash on delivery</li><li>🔁 Easy returns</li></ul>
          {p.description && <div className="desc"><h3>Product details</h3><p>{p.description}</p></div>}
        </div>
      </div>
      {related.length > 0 && (
        <section className="sec">
          <div className="sec-title"><h2><span className="orn">❖</span> Similar products <span className="orn">❖</span></h2></div>
          <div className="grid">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div>
        </section>
      )}
    </div>
  )
}
