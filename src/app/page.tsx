
'use client';

import { useEffect, useState } from 'react';

type Product = {
  id: number;
  name: string;
  sku: string;
  active?: boolean;
};

type Code = {
  id: number;
  product_id: number;
  status: string;
  created_at: string;
};

type Order = {
  id: number;
  marketplace_id: number;
  external_order_id: string;
  rt_code_id: number;
  status: string;
  created_at: string;
  reservation_id: string | null;
};

const nav = [
  'Overview',
  'Products',
  'RT Codes',
  'Orders',
  'Integrations',
  'Settings',
];

export default function Home() {
  const [tab, setTab] = useState('Overview');
  const [products, setProducts] = useState<Product[]>([]);
  const [codes, setCodes] = useState<Code[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [productId, setProductId] = useState('');
  const [bulk, setBulk] = useState('');
  const [notice, setNotice] = useState('');

  const [panelPassword, setPanelPassword] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginMessage, setLoginMessage] = useState('');

  const [retailPrice, setRetailPrice] = useState('');
  const [rowRetailPrice, setRowRetailPrice] = useState('');
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceMessage, setPriceMessage] = useState('');

  async function login() {
    setLoginLoading(true);
    setLoginMessage('');

    try {
      const response = await fetch('/api/panel/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password: panelPassword }),
      });

      const data = await response.json();

      if (!response.ok) {
        setLoginMessage(data.error || 'Login failed');
        return;
      }

      setIsAuthenticated(true);
      setPanelPassword('');
      setLoginMessage('Giriş başarılı.');
    } catch {
      setLoginMessage('Bağlantı hatası.');
    } finally {
      setLoginLoading(false);
    }
  }

  async function load() {
    setLoading(true);
    setError('');

    try {
      const [productsResponse, codesResponse] = await Promise.all([
        fetch('/api/products'),
        fetch('/api/rt-codes'),
      ]);

      const productsData = await productsResponse.json();
      const codesData = await codesResponse.json();

      if (!productsResponse.ok) {
        throw new Error(
          productsData.error || 'Products could not be loaded',
        );
      }

      if (!codesResponse.ok) {
        throw new Error(
          codesData.error || 'RT codes could not be loaded',
        );
      }

      setProducts(productsData.products || []);
      setCodes(codesData.codes || []);

      if (productsData.products?.length && !productId) {
        setProductId(String(productsData.products[0].id));
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Database connection failed',
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadOrders() {
    setOrdersLoading(true);
    setError('');

    try {
      const response = await fetch('/api/orders');
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Orders could not be loaded');
      }

      setOrders(result.orders || []);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Orders loading failed',
      );
    } finally {
      setOrdersLoading(false);
    }
  }

  useEffect(() => {
    if (isAuthenticated) {
      load();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated && tab === 'Orders') {
      loadOrders();
    }
  }, [tab, isAuthenticated]);

  async function updateG2APrice(
    region: 'EUROPE' | 'ROW',
    price: string,
  ) {
    if (
      !/^\d{1,9}(\.\d{1,2})?$/.test(price) ||
      Number(price) < 0.01
    ) {
      setPriceMessage('Geçerli bir Retail fiyatı girin.');
      return;
    }

    setPriceLoading(true);
    setPriceMessage('');

    try {
      const response = await fetch('/api/g2a/update-price', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          region,
          retailPrice: price.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        if (response.status === 401) {
          setIsAuthenticated(false);
          setLoginMessage(
            'Oturum sona ermiş. Lütfen tekrar giriş yapın.',
          );
        }

        throw new Error(result.error || 'Price update failed');
      }

      setPriceMessage(
        `${region} Retail fiyatı güncellendi: €${result.retail_price}`,
      );
    } catch (e) {
      setPriceMessage(
        e instanceof Error ? e.message : 'Price update failed',
      );
    } finally {
      setPriceLoading(false);
    }
  }

  async function importCodes() {
    setNotice('');
    setError('');

    try {
      const response = await fetch('/api/rt-codes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          product_id: Number(productId),
          codes: bulk,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        if (result.error === 'codes_already_exist') {
          setNotice(
            'Bu kodlar daha önce sisteme eklenmiş. Tekrar yüklenemez.',
          );
          return;
        }

        if (result.error === 'duplicate_codes_in_request') {
          setNotice(
            'Yüklediğiniz listede aynı kod birden fazla kez bulunuyor.',
          );
          return;
        }

        throw new Error(result.error || 'Import failed');
      }

      setNotice(`${result.inserted} code(s) imported.`);
      setBulk('');
      await load();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Import failed',
      );
    }
  }

  const available = codes.filter(
    (code) => code.status === 'available',
  ).length;

  const reserved = codes.filter(
    (code) => code.status === 'reserved',
  ).length;

  const sold = codes.filter(
    (code) => code.status === 'sold',
  ).length;

  if (!isAuthenticated) {
    return (
      <div className="shell">
        <div
          className="card"
          style={{
            maxWidth: '400px',
            margin: '100px auto',
            padding: '30px',
          }}
        >
          <h2>Panel Login</h2>

          <label>Admin Password</label>

          <input
            type="password"
            value={panelPassword}
            onChange={(e) => setPanelPassword(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === 'Enter' &&
                panelPassword.trim() &&
                !loginLoading
              ) {
                login();
              }
            }}
            placeholder="Enter admin password"
            autoComplete="current-password"
          />

          <button
            className="action primary"
            disabled={loginLoading || !panelPassword.trim()}
            onClick={login}
          >
            {loginLoading ? 'Logging in...' : 'Login'}
          </button>

          {loginMessage && <p>{loginMessage}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          TINDER <span style={{ color: '#8b9cff' }}>RT</span>
        </div>

        <nav className="nav">
          {nav.map((item) => (
            <button
              key={item}
              onClick={() => setTab(item)}
              className={tab === item ? 'active' : ''}
            >
              {item}
            </button>
          ))}
        </nav>

        <p
          className="muted"
          style={{ fontSize: 12, marginTop: 40 }}
        >
          Version 1.1 · Rebuild
        </p>
      </aside>

      <main className="main">
        <div className="eyebrow">Inventory operations</div>

        <h1 className="heading">
          {tab === 'Overview' ? 'Dashboard overview' : tab}
        </h1>

        <div
          style={{
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            marginBottom: 18,
          }}
        >
          <span className="muted">Database:</span>

          <span className="pill">
            {loading || ordersLoading
              ? 'Checking…'
              : error
                ? 'Not connected'
                : 'Connected'}
          </span>

          <button
            className="action"
            onClick={() => {
              load();

              if (tab === 'Orders') {
                loadOrders();
              }
            }}
          >
            Refresh data
          </button>
        </div>

        {error && (
          <div className="notice error">
            {error}
            <p>
              Veri yüklenirken bir hata oluştu. Ayrıntı için hata
              mesajını kontrol edin.
            </p>
          </div>
        )}

        {notice && <div className="notice">{notice}</div>}

        {tab === 'Overview' && (
          <>
            <section className="cards">
              <Stat label="Products" value={products.length} />
              <Stat label="Available RT codes" value={available} />
              <Stat label="Active reservations" value={reserved} />
              <Stat label="Sold codes" value={sold} />
            </section>

            <section className="section card">
              <h3>Products</h3>
              <ProductTable products={products} codes={codes} />
            </section>
          </>
        )}

        {tab === 'Products' && (
          <>
            <section className="card">
              <h3>Product catalogue</h3>
              <ProductTable products={products} codes={codes} />
            </section>

            <section className="section card">
              <h3>G2A Price Management</h3>

              <p className="muted">
                Tinder Platinum 6 Months
              </p>

              <label>EUROPE Retail Price (EUR)</label>

              <input
                type="number"
                min="0.01"
                step="0.01"
                value={retailPrice}
                onChange={(e) => setRetailPrice(e.target.value)}
                placeholder="15.00"
              />

              <button
                className="action primary"
                disabled={
                  priceLoading ||
                  !/^\d{1,9}(\.\d{1,2})?$/.test(retailPrice) ||
                  Number(retailPrice) < 0.01
                }
                onClick={() =>
                  updateG2APrice('EUROPE', retailPrice)
                }
              >
                Update EUROPE Price
              </button>

              <label>ROW Retail Price (EUR)</label>

              <input
                type="number"
                min="0.01"
                step="0.01"
                value={rowRetailPrice}
                onChange={(e) => setRowRetailPrice(e.target.value)}
                placeholder="26.00"
              />

              <button
                className="action primary"
                disabled={
                  priceLoading ||
                  !/^\d{1,9}(\.\d{1,2})?$/.test(rowRetailPrice) ||
                  Number(rowRetailPrice) < 0.01
                }
                onClick={() =>
                  updateG2APrice('ROW', rowRetailPrice)
                }
              >
                Update ROW Price
              </button>

              {priceMessage && (
                <div className="notice">{priceMessage}</div>
              )}

              <p className="muted">
                Only the G2A Retail price is updated.
                Business price is unchanged.
              </p>

              <p className="muted">
                ROW price update is not enabled in the API yet.
                The ROW button will currently return an error.
              </p>
            </section>
          </>
        )}

        {tab === 'RT Codes' && (
          <>
            <section className="card">
              <h3>Bulk import RT codes</h3>

              <p className="muted">
                Select a product and paste one code per line.
                Codes are sent to your existing Supabase database.
              </p>

              <label>Product</label>

              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
              >
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>

              <label>Codes</label>

              <textarea
                rows={8}
                value={bulk}
                onChange={(e) => setBulk(e.target.value)}
                placeholder="Paste one code per line"
              />

              <button
                className="action primary"
                disabled={!productId || !bulk.trim()}
                onClick={importCodes}
              >
                Import codes
              </button>
            </section>

            <section className="section card">
              <h3>Recent inventory (up to 500)</h3>

              <table className="table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Product ID</th>
                    <th>Status</th>
                    <th>Created</th>
                  </tr>
                </thead>

                <tbody>
                  {codes.map((code) => (
                    <tr key={code.id}>
                      <td>{code.id}</td>
                      <td>{code.product_id}</td>
                      <td>{code.status}</td>
                      <td>
                        {new Date(code.created_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}

        {tab === 'Orders' && (
          <section className="card">
            <h3>Orders</h3>

            <p className="muted">
              {ordersLoading
                ? 'Loading orders…'
                : `Total orders: ${orders.length}`}
            </p>

            <table className="table">
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Marketplace ID</th>
                  <th>External Order ID</th>
                  <th>RT Code ID</th>
                  <th>Status</th>
                  <th>Created</th>
                </tr>
              </thead>

              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.id}</td>
                    <td>{order.marketplace_id}</td>
                    <td>{order.external_order_id}</td>
                    <td>{order.rt_code_id}</td>
                    <td>{order.status}</td>
                    <td>
                      {new Date(order.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {!ordersLoading && orders.length === 0 && (
              <p className="muted">No orders found.</p>
            )}
          </section>
        )}

        {tab === 'Integrations' && (
          <section className="card">
            <h3>Marketplace integrations</h3>

            <p className="muted">
              G2A and GAMIVO API foundations are present.
              Live marketplace credentials and end-to-end verification
              are still required.
            </p>

            <div className="cards two">
              <div className="card">
                <b>G2A</b>
                <p className="muted">OAuth route foundation</p>
              </div>

              <div className="card">
                <b>GAMIVO</b>
                <p className="muted">API connection pending</p>
              </div>
            </div>
          </section>
        )}

        {tab === 'Settings' && (
          <section className="card">
            <h3>Supabase configuration</h3>

            <p className="muted">
              Do not paste secret keys into this page or send them in chat.
              The server needs the project URL and a server-side
              service-role/secret key stored only in the local .env.local file.
            </p>

            <p>
              <b>Project URL</b>
            </p>

            <code>
              https://pohvrpengmlfnkemenzr.supabase.co
            </code>

            <p className="muted">
              NEXT_PUBLIC_SUPABASE_URL is public.
              SUPABASE_SERVICE_ROLE_KEY must remain private and must
              never use the NEXT_PUBLIC_ prefix.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}

function Stat({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <div className="card">
      <div className="muted">{label}</div>
      <div className="value">{value}</div>
    </div>
  );
}

function ProductTable({
  products,
  codes,
}: {
  products: Product[];
  codes: Code[];
}) {
  return (
    <table className="table">
      <thead>
        <tr>
          <th>Product</th>
          <th>SKU</th>
          <th>Available stock</th>
          <th>Status</th>
        </tr>
      </thead>

      <tbody>
        {products.map((product) => (
          <tr key={product.id}>
            <td>{product.name}</td>
            <td>{product.sku}</td>
            <td>
              {
                codes.filter(
                  (code) =>
                    code.product_id === product.id &&
                    code.status === 'available',
                ).length
              }
            </td>
            <td>
              <span className="pill">Active</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
