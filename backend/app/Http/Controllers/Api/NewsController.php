<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\NewsPostResource;
use App\Models\NewsPost;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class NewsController extends Controller
{
    public function index(Request $request)
    {
        $query = NewsPost::with('author')->published();

        if ($request->boolean('all')) {
            $this->requireAdmin();
            $query = NewsPost::with('author');
        }

        if ($request->filled('q')) {
            $term = $request->string('q')->toString();
            $query->where(fn ($builder) => $builder->where('title', 'like', "%{$term}%")->orWhere('excerpt', 'like', "%{$term}%"));
        }

        return NewsPostResource::collection($query->latest('published_at')->paginate(12)->withQueryString());
    }

    public function show(string $post)
    {
        $news = NewsPost::with('author')
            ->where(fn ($query) => $query->where('slug', $post)->when(is_numeric($post), fn ($builder) => $builder->orWhere('id', (int) $post)))
            ->firstOrFail();

        if ($news->status !== 'published' && ! request()->user()?->isAdministrator()) {
            abort(404);
        }

        return $this->ok(new NewsPostResource($news));
    }

    public function store(Request $request)
    {
        $this->requireAdmin();
        $data = $this->validated($request);

        $post = NewsPost::create([
            ...$data,
            'author_id' => $request->user()->id,
            'slug' => Str::slug($data['title']),
            'published_at' => ($data['status'] ?? 'published') === 'published' ? now() : null,
        ]);

        AuditLogger::log('news.created', $post, ['title' => $post->title]);

        return $this->ok(new NewsPostResource($post->load('author')), 'Article created.', 201);
    }

    public function update(Request $request, NewsPost $post)
    {
        $this->requireAdmin();
        $data = $this->validated($request);

        if (isset($data['title']) && $data['title'] !== $post->title) {
            $data['slug'] = Str::slug($data['title']);
        }

        if (($data['status'] ?? $post->status) === 'published' && ! $post->published_at) {
            $data['published_at'] = now();
        }

        $post->update($data);
        AuditLogger::log('news.updated', $post);

        return $this->ok(new NewsPostResource($post->fresh()->load('author')), 'Article updated.');
    }

    public function destroy(NewsPost $post)
    {
        $this->requireAdmin();
        $post->delete();
        AuditLogger::log('news.deleted', $post);

        return $this->ok(null, 'Article deleted.');
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'excerpt' => ['nullable', 'string', 'max:500'],
            'body' => ['required', 'string'],
            'image_url' => ['nullable', 'url', 'max:500'],
            'status' => ['nullable', Rule::in(['draft', 'published'])],
        ]);
    }
}
