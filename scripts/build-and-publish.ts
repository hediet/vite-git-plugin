import { readFile, writeFile } from "fs/promises";
import { resolve } from "path";
import { SemanticVersion } from "@hediet/semver";
import { exec } from "@actions/exec";

const packageJsonPath = resolve(__dirname, "../package.json");

export async function run(): Promise<void> {
	const packageJson = await readJsonFile<{ version: string }>(packageJsonPath);
	const stableVersion = SemanticVersion.parse(packageJson.version);

	const gh = new GitHubClient();
	const stableTag = `v${stableVersion}`;
	const stableGhTagExists = await gh.tagExists(getRepo(), stableTag);

	if (!stableGhTagExists) {
		// No tag - do stable release and create tag
		console.log(`No tag found for ${stableTag}, publishing stable release ${stableVersion}...`);
		await buildAndPublish('stable', stableVersion);
		await gh.createTag(getRepo(), stableTag, getSha());
	} else {
		// Tag exists - do prerelease with incMinor
		const runNumber = process.env.GITHUB_RUN_NUMBER;
		const preReleaseNumber = getPreReleasePatchNumber(Number(runNumber));
		const previewVersion = stableVersion.with({ minor: stableVersion.minor + 1, patch: preReleaseNumber });

		console.log(`Tag ${stableTag} exists, publishing prerelease ${previewVersion}...`);
		await buildAndPublish('preRelease', previewVersion);

		const previewTag = `v${previewVersion}`;
		await gh.createTag(getRepo(), previewTag, getSha());
	}
}

async function buildAndPublish(releaseType: 'stable' | 'preRelease', version: SemanticVersion) {
	console.log(`Publishing ${releaseType} version ${version}...`);

	const packageJson = await readJsonFile<any>(packageJsonPath);
	packageJson.version = version.toString();
	await writeJsonFile(packageJsonPath, packageJson);

	await exec("npm", ["run", "build"]);
	await exec("npm", ["publish", "--tag", releaseType === 'preRelease' ? 'next' : 'latest']);
}

function getPreReleasePatchNumber(runNumber: number): number {
	return Number(`${formatDate(new Date())}${padN(Number(runNumber) % 1000, 3)}`);
}

function formatDate(date: Date): string {
	const year = date.getUTCFullYear() % 100;
	const month = date.getUTCMonth() + 1;
	const day = date.getUTCDate();

	return `${year}${padN(month, 2)}${padN(day, 2)}`;
}

function padN(num: number, n: number): string {
	return num.toString().padStart(n, '0');
}

interface IRepo {
	owner: string;
	repo: string;
}

function getRepo(): IRepo {
	const [owner, repo] = process.env.GITHUB_REPOSITORY!.split('/');
	return { owner, repo };
}

function getSha(): string {
	return process.env.GITHUB_SHA!;
}

class GitHubClient {
	private readonly token: string = process.env.GITHUB_TOKEN!;

	private async request(endpoint: string, options: RequestInit = {}) {
		const response = await fetch(`https://api.github.com${endpoint}`, {
			...options,
			headers: {
				...options.headers,
				Authorization: `token ${this.token}`,
				'Content-Type': 'application/json',
			},
		});
		if (!response.ok) {
			throw new Error(`GitHub API request failed: ${response.statusText}, ${await response.text()}`);
		}
		return response.json();
	}

	async tagExists(repo: IRepo, tag: string): Promise<boolean> {
		try {
			await this.request(`/repos/${repo.owner}/${repo.repo}/git/refs/tags/${tag}`);
			return true;
		} catch {
			return false;
		}
	}

	async createTag(repo: IRepo, tag: string, sha: string): Promise<void> {
		await this.request(`/repos/${repo.owner}/${repo.repo}/git/refs`, {
			method: 'POST',
			body: JSON.stringify({
				ref: `refs/tags/${tag}`,
				sha,
			}),
		});
	}
}

async function readJsonFile<T>(path: string): Promise<T> {
	const content = await readFile(path, 'utf-8');
	return JSON.parse(content);
}

async function writeJsonFile(path: string, data: unknown): Promise<void> {
	const content = JSON.stringify(data, null, '\t');
	await writeFile(path, content, 'utf-8');
}

run().catch((error) => {
	console.error(error);
	process.exit(1);
});
