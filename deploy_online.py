"""Puts KALVI online as a free Hugging Face Space that uses Google's hosted Gemma. Run through deploy-online.bat."""
import getpass, sys
from huggingface_hub import HfApi

print("KALVI online demo setup")
print("You need two free things:")
print("  1. A Hugging Face token with WRITE access: https://huggingface.co/settings/tokens")
print("  2. A Google AI Studio API key: https://aistudio.google.com/apikey")
print("(Typing is hidden when you paste a key. Just paste and press Enter.)\n")
token = getpass.getpass("Hugging Face token: ").strip()
api = HfApi(token=token)
try:
    user = api.whoami()["name"]
except Exception as e:
    sys.exit(f"That token did not work: {e}")
name = input("Name for the Space [kalvi]: ").strip() or "kalvi"
key = getpass.getpass("Google AI Studio API key: ").strip()
if not key:
    sys.exit("The API key is needed.")
repo = f"{user}/{name}"
api.create_repo(repo, repo_type="space", space_sdk="docker", exist_ok=True)
api.add_space_secret(repo, "KALVI_API_KEY", key)
print("Uploading KALVI... this can take a few minutes.")
api.upload_folder(repo_id=repo, repo_type="space", folder_path=".",
                  ignore_patterns=["models/*", ".venv/*", "web/node_modules/*", "data/*", "*.zip", "__pycache__/*",
                                   "*/__pycache__/*", "compare-report.txt", ".git/*"])
print(f"\nDone. The Space is building (takes about 5 minutes). Your public link:\n  https://huggingface.co/spaces/{repo}")
print(f"Direct app address once it is running:\n  https://{user.lower()}-{name.lower()}.hf.space")
