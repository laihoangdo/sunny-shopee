import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router';
import {
  Newspaper,
  ThumbsUp,
  MapPin,
  ShoppingBag,
  Plus,
  Image as ImageIcon,
  Store,
} from 'lucide-react';
import { ShopeeHeader } from '../../components/ShopeeHeader';
import { useAuth } from '../../context/AuthContext';
import { useLocationArea } from '../../context/LocationContext';
import { apiFetch, uploadImageToR2 } from '../../lib/api';
import { formatTime, formatVnd } from '../../lib/format';

export function CommunityPage() {
  const { user } = useAuth();
  const { provinceId, districtId, wardId, locationLabel } = useLocationArea();
  const [posts, setPosts] = useState<any[]>([]);
  const [myProducts, setMyProducts] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    postType: 'RAO_VAT' as 'RAO_VAT' | 'HANG_MOI_VE' | 'TIM_DO',
    title: '',
    content: '',
    imageUrl: '',
    productId: '',
  });

  const loadPosts = useCallback(async () => {
    const params = new URLSearchParams();
    if (wardId) params.set('wardId', String(wardId));
    else if (districtId) params.set('districtId', String(districtId));
    const data = await apiFetch<{ posts: any[] }>(`/api/community/posts?${params.toString()}`);
    setPosts(data.posts || []);
  }, [wardId, districtId]);

  useEffect(() => {
    loadPosts().catch(() => {});
  }, [loadPosts]);

  useEffect(() => {
    if (user?.role === 'VENDOR') {
      apiFetch<any>('/api/seller/products')
        .then((res) => setMyProducts(res.products || []))
        .catch(() => {});
    }
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/community/posts', {
      method: 'POST',
      body: JSON.stringify({
        ...form,
        productId: form.productId ? Number(form.productId) : null,
        provinceId,
        districtId,
        wardId,
      }),
    });
    setForm({ postType: 'RAO_VAT', title: '', content: '', imageUrl: '', productId: '' });
    setShowForm(false);
    loadPosts();
  };

  const badgeLabel = (t: string) =>
    t === 'HANG_MOI_VE'
      ? { text: 'Hàng tươi mới về', cls: 'bg-emerald-100 text-emerald-800' }
      : t === 'TIM_DO'
        ? { text: 'Tìm đồ / Hỏi đáp', cls: 'bg-blue-100 text-blue-800' }
        : { text: 'Rao vặt / Thanh lý', cls: 'bg-amber-100 text-amber-800' };

  return (
    <div className="min-h-[100dvh] pb-24 md:pb-12 overflow-x-hidden">
      <ShopeeHeader />
      <main className="max-w-3xl mx-auto px-2.5 sm:px-3 py-4 sm:py-5 space-y-4">
        <div className="bg-white rounded-sm shadow-xs p-4 flex flex-wrap items-center justify-between gap-3 border-t-4 border-[#ee4d2d]">
          <div>
            <h1 className="text-lg font-black text-gray-900 flex items-center gap-2">
              <Newspaper className="w-5 h-5 text-[#ee4d2d]" /> Chợ Quê / Rao Vặt Xã
            </h1>
            <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
              <MapPin className="w-3.5 h-3.5 text-[#ee4d2d]" /> Bảng tin cộng đồng tại {locationLabel}
            </p>
          </div>
          {user ? (
            <button
              onClick={() => setShowForm((s) => !s)}
              className="bg-[#ee4d2d] hover:bg-[#d73211] text-white px-4 py-2 rounded text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Đăng Tin Mới
            </button>
          ) : (
            <Link to="/login" className="text-xs text-[#ee4d2d] font-bold underline">
              Đăng nhập để đăng tin
            </Link>
          )}
        </div>

        {showForm && (
          <form onSubmit={handleSubmit} className="bg-white rounded-sm shadow-xs p-4 space-y-3">
            <div className="grid sm:grid-cols-2 gap-2">
              <select
                value={form.postType}
                onChange={(e) => setForm({ ...form, postType: e.target.value as any })}
                className="border rounded px-3 py-2 text-xs font-semibold"
              >
                <option value="RAO_VAT">Rao vặt / Thanh lý đồ cũ</option>
                <option value="HANG_MOI_VE">Đại lý báo hàng tươi mới về</option>
                <option value="TIM_DO">Tìm đồ / Hỏi mua tại xã</option>
              </select>
              {user?.role === 'VENDOR' && myProducts.length > 0 && (
                <select
                  value={form.productId}
                  onChange={(e) => setForm({ ...form, productId: e.target.value })}
                  className="border rounded px-3 py-2 text-xs"
                >
                  <option value="">-- Gắn sản phẩm mua ngay (tùy chọn) --</option>
                  {myProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatVnd(p.price)})
                    </option>
                  ))}
                </select>
              )}
            </div>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Tiêu đề bài đăng..."
              className="w-full border rounded px-3 py-2 text-sm"
            />
            <textarea
              required
              rows={3}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              placeholder="Nội dung chi tiết, số điện thoại liên hệ..."
              className="w-full border rounded px-3 py-2 text-sm"
            />
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs text-[#ee4d2d] border border-dashed border-[#ee4d2d] px-3 py-1.5 rounded flex items-center gap-1 cursor-pointer">
                <ImageIcon className="w-4 h-4" />
                {form.imageUrl ? 'Đã tải ảnh ✓' : 'Đính kèm ảnh (R2)'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const url = await uploadImageToR2(f, 'community');
                    setForm({ ...form, imageUrl: url });
                  }}
                />
              </label>
              <button
                type="submit"
                className="bg-[#ee4d2d] text-white px-5 py-2 rounded text-xs font-bold cursor-pointer"
              >
                Đăng Bài Ngay
              </button>
            </div>
          </form>
        )}

        <div className="space-y-3">
          {posts.map((post) => {
            const b = badgeLabel(post.postType);
            return (
              <article key={post.id} className="bg-white rounded-sm shadow-xs p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-full bg-orange-100 text-[#ee4d2d] flex items-center justify-center font-bold text-sm">
                      {post.authorRole === 'VENDOR' ? (
                        <Store className="w-4 h-4" />
                      ) : (
                        post.authorName?.[0] || 'U'
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-gray-900">{post.authorName}</div>
                      <div className="text-[11px] text-gray-400">
                        {post.wardName} • {formatTime(post.createdAt)}
                      </div>
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${b.cls}`}>
                    {b.text}
                  </span>
                </div>

                <div>
                  <h2 className="font-bold text-sm text-gray-900">{post.title}</h2>
                  <p className="text-xs text-gray-700 mt-1 whitespace-pre-line leading-relaxed">
                    {post.content}
                  </p>
                </div>

                {post.imageUrl && (
                  <img
                    src={post.imageUrl}
                    alt={post.title}
                    className="w-full max-h-72 object-cover rounded border"
                  />
                )}

                {post.attachedProduct && (
                  <Link
                    to={`/product/${post.attachedProduct.id}`}
                    className="flex items-center justify-between gap-3 bg-orange-50 border border-orange-200 rounded p-2.5 hover:bg-orange-100 transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={post.attachedProduct.image}
                        alt=""
                        className="w-12 h-12 rounded object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-gray-900 truncate">
                          {post.attachedProduct.name}
                        </div>
                        <div className="text-sm font-black text-[#ee4d2d]">
                          {formatVnd(post.attachedProduct.price)}
                        </div>
                      </div>
                    </div>
                    <span className="bg-[#ee4d2d] text-white text-xs font-bold px-3 py-1.5 rounded shrink-0 flex items-center gap-1">
                      <ShoppingBag className="w-3.5 h-3.5" /> Mua ngay
                    </span>
                  </Link>
                )}

                <div className="pt-2 border-t flex items-center justify-between text-xs text-gray-500">
                  <button
                    onClick={async () => {
                      if (!user) return;
                      await apiFetch(`/api/community/posts/${post.id}/like`, { method: 'POST' });
                      loadPosts();
                    }}
                    className="flex items-center gap-1 hover:text-[#ee4d2d] cursor-pointer"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" /> Hữu ích ({post.likesCount})
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}
