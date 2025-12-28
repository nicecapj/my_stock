# Deployment Guide

Follow these steps to deploy your stock dashboard to GitHub Pages.

## Prerequisites
- You must have a GitHub account.
- You must have `git` installed.

## Steps

1.  **Initialize Git (Done for you)**
    I have already initialized git and committed the files locally.

2.  **Create a Repository on GitHub**
    - Go to [GitHub.com](https://github.com) and create a new repository.
    - Name it `ai_project`.

3.  **Link and Push**
    - Run the following commands in your terminal:
    ```bash
    git remote add origin https://github.com/nicecapj/ai_project.git
    git branch -M main
    git push -u origin main
    ```

4.  **Deploy**
    - Run the deployment script:
    ```bash
    npm run deploy
    ```
    - This command will build your project and push it to a `gh-pages` branch.

5.  **Enable GitHub Pages**
    - Go to your repository settings on GitHub.
    - Navigate to **Pages**.
    - Ensure the **Source** is set to `Deploy from a branch`.
    - Select `gh-pages` branch and `/ (root)` folder.
    - Click **Save**.

6.  **View Your Site**
    - After a few minutes, your site will be live at `https://nicecapj.github.io/ai_project/`.
