import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
    ArrowLeft,
    Loader2,
      CheckCircle2,
    AlertCircle,
        Package,
    Star,
    RefreshCw
} from 'lucide-react';
import { AdminLayout } from '../../components/layout/AdminLayout';
import { PhotoGallery } from '../../components/admin/PhotoGallery';
import { productService } from '../../services/productService';
import { Button } from '../../components/ui/button';
import { Switch } from '../../components/ui/switch';

export const EditProductPage = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        name: '',
        description: '',
        price: '',
        compareAtPrice: '',
        category: '',
        sku: '',
        stock: '0',
        lowStockThreshold: '5',
        isFeatured: false,
        images: [] as string[]
    });

    const [isLoading, setIsLoading] = useState(true);
    const [isUploading, setIsUploading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);

    useEffect(() => {
        if (id) fetchProduct();
    }, [id]);

    const fetchProduct = async () => {
        try {
            setIsLoading(true);
            const product = await productService.getProduct(id!);
            setFormData({
                name: product.name,
                description: product.description || '',
                price: product.price.toString(),
                compareAtPrice: product.compareAtPrice?.toString() || '',
                category: product.category || '',
                sku: product.sku || '',
                stock: product.inventory?.quantity.toString() || '0',
                lowStockThreshold: product.inventory?.lowStockThreshold.toString() || '5',
                isFeatured: product.isFeatured || false,
                images: product.images || []
            });
        } catch (err) {
            setError('Could not load product details');
        } finally {
            setIsLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (!formData.name || !formData.price || formData.images.length === 0) {
            setError('Name, Price, and at least one image are required');
            return;
        }

        setIsSaving(true);
        try {
            await productService.updateProduct(id!, {
                name: formData.name,
                description: formData.description,
                price: parseFloat(formData.price),
                compareAtPrice: formData.compareAtPrice ? parseFloat(formData.compareAtPrice) : undefined,
                category: formData.category,
                isFeatured: formData.isFeatured,
                images: formData.images,
                inventory: {
                    quantity: parseInt(formData.stock),
                    lowStockThreshold: parseInt(formData.lowStockThreshold)
                }
            } as any);

            setSuccess(true);
            setTimeout(() => navigate('/admin/products'), 1500);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'The product could not be saved. Check the details and try again.');
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) {
        return (
            <AdminLayout>
                <div className="min-h-screen flex flex-col items-center justify-center gap-4">
                    <div className="w-12 h-12 border-4 border-[#F5F1E8] border-t-[#8B5A2B] rounded-full animate-spin" />
                    <p className="text-[#A67B5B] text-sm font-bold uppercase tracking-widest">Loading Catalog Detail...</p>
                </div>
            </AdminLayout>
        );
    }

    return (
        <AdminLayout>
            <div className="max-w-5xl mx-auto p-6 lg:p-10 space-y-10">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                    <div className="flex items-center gap-6">
                        <button
                            onClick={() => navigate('/admin/products')}
                            className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center border border-[#E8DFD0] text-[#5D3A1A] hover:bg-[#8B5A2B] hover:text-white transition-all shadow-sm"
                        >
                            <ArrowLeft size={20} />
                        </button>
                        <div>
                            <p className="text-[10px] font-bold text-[#A67B5B] uppercase tracking-[0.2em] mb-1">Product Studio / Edit</p>
                            <h1 className="text-3xl font-bold text-[#5D3A1A]" style={{ fontFamily: 'Playfair Display, serif' }}>
                                Refine Piece
                            </h1>
                        </div>
                    </div>

                    <div className="flex gap-3">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => navigate('/admin/products')}
                            className="h-12 px-6 border-[#D4C4A8] text-[#5D3A1A] rounded-xl hover:bg-[#FAF7F2]"
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={handleSubmit}
                            disabled={isSaving || isUploading}
                            className="h-12 px-8 bg-[#8B5A2B] hover:bg-[#6B4423] text-white rounded-xl shadow-lg shadow-[#8B5A2B]/20 transition-all hover:-translate-y-0.5"
                        >
                            {isSaving ? <Loader2 className="animate-spin" size={18} /> : <span>Update Record</span>}
                        </Button>
                    </div>
                </div>

                {error && (
                    <div role="alert" className="p-4 bg-red-50 border border-red-100 rounded-2xl text-red-700 text-sm flex items-center gap-3 animate-shake">
                        <AlertCircle size={18} /> {error}
                    </div>
                )}

                {success && (
                    <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-700 text-sm flex items-center gap-3 animate-fade-in">
                        <CheckCircle2 size={18} /> Catalog updated successfully.
                    </div>
                )}

                <div className="grid lg:grid-cols-3 gap-8 items-start">
                    {/* Main Info */}
                    <div className="lg:col-span-2 space-y-8">
                        <div className="bg-white rounded-3xl border border-[#E8DFD0] p-8 shadow-sm space-y-8">
                            <div className="space-y-6">
                                <div className="grid gap-2">
                                    <label className="text-[10px] font-bold text-[#A67B5B] uppercase tracking-widest pl-1">Product Name</label>
                                    <input
                                        type="text"
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        className="w-full px-5 py-4 bg-[#FAF7F2] border border-[#D4C4A8] rounded-2xl focus:outline-none focus:ring-4 focus:ring-[#8B5A2B]/5 focus:border-[#8B5A2B] transition-all font-medium text-[#5D3A1A]"
                                    />
                                </div>

                                <div className="grid gap-2">
                                    <label className="text-[10px] font-bold text-[#A67B5B] uppercase tracking-widest pl-1">Description</label>
                                    <textarea
                                        rows={6}
                                        value={formData.description}
                                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                        className="w-full px-5 py-4 bg-[#FAF7F2] border border-[#D4C4A8] rounded-2xl focus:outline-none focus:ring-4 focus:ring-[#8B5A2B]/5 focus:border-[#8B5A2B] transition-all font-medium text-[#5D3A1A] resize-none"
                                    />
                                </div>
                            </div>
                        </div>

                        <PhotoGallery
                          photos={formData.images}
                          setPhotos={update => setFormData(prev => ({ ...prev, images: update(prev.images) }))}
                          onError={setError}
                          uploading={isUploading}
                          setUploading={setIsUploading}
                        />
                    </div>

                    {/* Specs */}
                    <div className="space-y-8">
                        <div className="bg-white rounded-3xl border border-[#E8DFD0] p-8 shadow-sm space-y-8">
                            <div className="space-y-6">
                                <div className="flex items-center justify-between p-4 bg-[#FAF7F2] rounded-2xl border border-[#E8DFD0]">
                                    <div className="flex items-center gap-3">
                                        <Star className={`w-5 h-5 ${formData.isFeatured ? 'text-yellow-500 fill-yellow-500' : 'text-[#D4C4A8]'}`} />
                                        <span className="text-sm font-bold text-[#5D3A1A]">Featured</span>
                                    </div>
                                    <Switch
                                        checked={formData.isFeatured}
                                        onCheckedChange={(v) => setFormData({ ...formData, isFeatured: v })}
                                    />
                                </div>

                                <div className="grid gap-2">
                                    <label className="text-[10px] font-bold text-[#A67B5B] uppercase tracking-widest pl-1">Category</label>
                                    <input
                                        type="text"
                                        value={formData.category}
                                        onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                                        className="w-full px-5 py-3.5 bg-[#FAF7F2] border border-[#D4C4A8] rounded-2xl focus:outline-none focus:ring-4 focus:ring-[#8B5A2B]/5 focus:border-[#8B5A2B] transition-all font-medium text-[#5D3A1A] text-sm"
                                    />
                                </div>

                                <div className="grid gap-2">
                                    <label className="text-[10px] font-bold text-[#A67B5B] uppercase tracking-widest pl-1">Product SKU</label>
                                    <div className="w-full px-5 py-3.5 bg-white border border-[#F5F1E8] rounded-2xl text-[#A67B5B] text-sm font-mono flex items-center justify-between">
                                        <span>{formData.sku}</span>
                                        <RefreshCw size={12} className="opacity-50" />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="bg-white rounded-3xl border border-[#E8DFD0] p-8 shadow-sm space-y-8">
                            <div className="grid gap-6">
                                <div className="grid gap-2">
                                    <label className="text-[10px] font-bold text-[#A67B5B] uppercase tracking-widest pl-1">Retail Price (₦)</label>
                                    <input
                                        type="number"
                                        value={formData.price}
                                        onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                                        className="w-full px-5 py-3.5 bg-[#FAF7F2] border border-[#D4C4A8] rounded-2xl focus:outline-none font-bold text-[#8B5A2B] text-lg"
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <label className="text-[10px] font-bold text-[#A67B5B] uppercase tracking-widest pl-1">Original Price</label>
                                    <input
                                        type="number"
                                        value={formData.compareAtPrice}
                                        onChange={(e) => setFormData({ ...formData, compareAtPrice: e.target.value })}
                                        className="w-full px-5 py-3.5 bg-[#FAF7F2] border border-[#D4C4A8] rounded-2xl focus:outline-none font-medium text-[#A67B5B] line-through text-sm"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="bg-white rounded-3xl border border-[#E8DFD0] p-8 shadow-sm space-y-6">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center text-orange-500">
                                    <Package size={20} />
                                </div>
                                <h2 className="text-xl font-bold text-[#5D3A1A]" style={{ fontFamily: 'Playfair Display, serif' }}>Inventory</h2>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="grid gap-2">
                                    <label className="text-[10px] font-bold text-[#A67B5B] uppercase tracking-widest pl-1">In Stock</label>
                                    <input
                                        type="number"
                                        value={formData.stock}
                                        onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
                                        className="w-full px-5 py-3.5 bg-[#FAF7F2] border border-[#D4C4A8] rounded-2xl focus:outline-none font-bold text-[#5D3A1A] text-sm text-center"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </AdminLayout>
    );
};
